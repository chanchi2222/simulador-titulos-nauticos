#!/usr/bin/env python3
"""
Importa un examen PY/CY partido en dos módulos como UN solo examen de 40.

Muchas comunidades (Valenciana, Cataluña, Galicia, Canarias...) parten PY y
CY en "módulo genérico" + "módulo de navegación". En la app tiene que haber un
único examen con las 40 preguntas, así que este script:

  1. parsea los dos PDFs (scripts/exam_parser.py: texto + respuesta en rojo)
  2. asigna el bloque del temario por posición (1-10 / 11-20 de cada módulo)
  3. renumera 1..40
  4. fusiona los dos PDFs en uno y lo sube al bucket
  5. crea el examen y las preguntas, con explicación generada por Groq
     a partir de la respuesta YA verificada (no se le deja adivinar)

Uso
    python scripts/import-exam-modules.py --m1 gen.pdf --m2 nav.pdf \
        --region "Comunitat Valenciana" --year 2025 --month Abril \
        --license PY --dry-run
    ... --upload
"""
import argparse
import json
import os
import re
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from exam_parser import parse_pdf

GROQ_URL = 'https://api.groq.com/openai/v1/chat/completions'
GROQ_MODEL = 'qwen/qwen3.8-27b'

BLOCKS = {
    # rangos tomados de js/config.js (temario oficial de cada título)
    'PY': [('Seguridad en la mar', 1, 10), ('Meteorología', 11, 20),
           ('Teoría de navegación', 21, 30), ('Navegación carta', 31, 40)],
    'CY': [('Teoría de navegación', 1, 10), ('Cálculo de navegación', 11, 20),
           ('Meteorología', 21, 30), ('Inglés', 31, 40)],
}


def env():
    """Claves del proyecto + entorno + .env de Hermes (de ahí sale TokenRouter)."""
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    kv = dict(re.findall(r'^([A-Z_]+)=(.+)$', open(os.path.join(root, '.env'), encoding='utf-8').read(), re.M))
    hermes_env = os.path.join(os.path.expanduser('~'), 'AppData', 'Local', 'hermes', '.env')
    if os.path.exists(hermes_env):
        for k, v in re.findall(r'^([A-Za-z0-9_]+)\s*=\s*(.+)$',
                               open(hermes_env, encoding='utf-8').read(), re.M):
            kv.setdefault(k, v)
    for k, v in os.environ.items():
        if k.endswith('_API_KEY'):
            kv.setdefault(k, v)
    return kv


def block_for(license_type, order):
    for name, a, b in BLOCKS.get(license_type, BLOCKS['PY']):
        if a <= order <= b:
            return name
    return BLOCKS[license_type][-1][0]


def merge_pdfs(paths, out):
    import pypdf
    w = pypdf.PdfWriter()
    for p in paths:
        for page in pypdf.PdfReader(p).pages:
            w.add_page(page)
    with open(out, 'wb') as f:
        w.write(f)
    return out


PROVIDERS = [
    # TokenRouter es el proveedor de Hermes: la clave vive en ~/AppData/Local/hermes/.env
    ('tokenrouter', 'https://api.tokenrouter.com/v1/chat/completions',
     'HERMES_PROVIDER_TOKENROUTER_F043DF95_API_KEY', 'deepseek/deepseek-v4.1-flash-1017-free'),
    ('groq', 'https://api.groq.com/openai/v1/chat/completions', 'GROQ_API_KEY', 'qwen/qwen3.8-27b'),
    ('deepseek', 'https://api.deepseek.com/v1/chat/completions', 'DEEPSEEK_API_KEY', 'deepseek-flash'),
    ('gemini', 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions',
     'GEMINI_API_KEY', 'gemini-2.5-flash'),
    ('openrouter', 'https://openrouter.ai/api/v1/chat/completions', 'OPENROUTER_API_KEY',
     'qwen/qwen4-35b-a3b'),
]


def llm_explanations(rows, kv, batch=10):
    """Explicación por pregunta DÁNDOLE la respuesta ya verificada.

    Prueba los proveedores en orden; si todos fallan (sin saldo, clave
    revocada), deja la explicación a None en vez de rellenarla con una
    frase plantilla que parecería contenido real.
    """
    out = [None] * len(rows)
    for i in range(0, len(rows), batch):
        chunk = rows[i:i + batch]
        items = [{'n': j + 1, 'pregunta': r['question_text'][:400],
                  'opciones': r['options'], 'correcta': 'ABCD'[r['correct_index']],
                  'texto_correcto': r['options'][r['correct_index']]}
                 for j, r in enumerate(chunk)]
        prompt = (
            'Eres profesor de titulaciones náuticas de recreo (España). '
            'Para cada pregunta te doy la opción CORRECTA ya verificada. '
            'Escribe una explicación de 1-2 frases en español explicando POR QUÉ '
            'esa opción es la correcta. No cambies la respuesta, no inventes datos '
            'numéricos que no aparezcan. Devuelve SOLO un JSON array: '
            '[{"n":1,"explicacion":"..."}, ...]\n\n'
            + json.dumps(items, ensure_ascii=False)
        )
        body = json.dumps({'model': '', 'messages': [{'role': 'user', 'content': prompt}],
                           'temperature': 0.2, 'max_tokens': 2000}).encode()
        hecho = False
        for nombre, url_p, keyname, model in PROVIDERS:
            key = kv.get(keyname, '').strip('"')
            if not key:
                continue
            payload = json.loads(body)
            payload['model'] = model
            req = urllib.request.Request(url_p, data=json.dumps(payload).encode(),
                                         headers={'Authorization': 'Bearer ' + key,
                                                  'Content-Type': 'application/json'})
            try:
                with urllib.request.urlopen(req, timeout=120) as r:
                    data = json.loads(r.read())
                txt = data['choices'][0]['message']['content']
                m = re.search(r'\[.*\]', txt, re.S)
                parsed = json.loads(m.group(0)) if m else []
                for item in parsed:
                    idx = i + int(item['n']) - 1
                    if 0 <= idx < len(out):
                        out[idx] = str(item.get('explicacion', '')).strip() or None
                print(f'  explicaciones {i+1}-{i+len(chunk)}: {len(parsed)} ok ({nombre})')
                hecho = True
                break
            except Exception as e:
                print(f'  {nombre}: {e}')
        if not hecho:
            print(f'  explicaciones {i+1}-{i+len(chunk)}: SIN PROVEEDOR')
    faltan = sum(1 for x in out if not x)
    if faltan:
        print(f'⚠️  {faltan} preguntas quedan SIN explicación (hay que redactarlas a mano)')
    return out


def call(url, key, path, method='GET', payload=None, raw=None, ctype='application/json'):
    data = raw if raw is not None else (json.dumps(payload).encode() if payload is not None else None)
    req = urllib.request.Request(url + path, data=data, method=method,
                                 headers={'apikey': key, 'Authorization': 'Bearer ' + key,
                                          'Content-Type': ctype, 'Prefer': 'return=representation'})
    with urllib.request.urlopen(req, timeout=180) as r:
        body = r.read()
        return json.loads(body) if body else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--m1', required=True, help='módulo genérico')
    ap.add_argument('--m2', required=True, help='módulo de navegación')
    ap.add_argument('--region', required=True)
    ap.add_argument('--year', type=int, required=True)
    ap.add_argument('--month', required=True)
    ap.add_argument('--license', default='PY')
    ap.add_argument('--title')
    ap.add_argument('--pdf-order', choices=['m1m2', 'm2m1'], default='m1m2',
                    help='orden de las páginas en el PDF fusionado (por defecto, el de los argumentos)')
    ap.add_argument('--no-explanations', action='store_true',
                    help='importar sin explicaciones (se generan luego, una a una, con '
                         'scripts/gen-explanations.py)')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--upload', action='store_true')
    args = ap.parse_args()

    q1 = parse_pdf(args.m1)
    q2 = parse_pdf(args.m2)
    print(f'módulo 1: {len(q1)} preguntas · {sum(1 for q in q1 if q["correct_index"] is not None)} con respuesta')
    print(f'módulo 2: {len(q2)} preguntas · {sum(1 for q in q2 if q["correct_index"] is not None)} con respuesta')

    if any(q['correct_index'] is None for q in q1 + q2):
        print('⚠️  hay preguntas sin respuesta clara: no se sube nada')
        return

    rows = []
    for q in q1:
        rows.append({'question_text': q['stem'], 'options': q['options'],
                     'correct_index': q['correct_index'], 'src_order': q['number']})
    for q in q2:
        rows.append({'question_text': q['stem'], 'options': q['options'],
                     'correct_index': q['correct_index'], 'src_order': q['number']})

    for i, r in enumerate(rows, 1):
        r['question_order'] = i
        r['module'] = block_for(args.license, i)
        r['license_type'] = args.license

    import collections
    print(f'\n{len(rows)} preguntas · módulos: {dict(collections.Counter(r["module"] for r in rows))}')
    print('distribución de respuestas:',
          dict(sorted(collections.Counter('ABCD'[r['correct_index']] for r in rows).items())))
    for r in rows[:2] + rows[20:22]:
        print(f"  {r['question_order']:2}. [{r['module']}] {r['question_text'][:70]}")

    if args.dry_run or not args.upload:
        print('\n(dry-run: no se sube nada)')
        return

    kv = env()
    url = kv['VITE_SUPABASE_URL'].strip('"').rstrip('/')
    key = kv['SUPABASE_SERVICE_ROLE_KEY'].strip('"')
    title = args.title or f'{args.license} - {args.region} - {args.month} {args.year}'

    print('\ngenerando explicaciones…')
    expl = [None] * len(rows) if args.no_explanations else llm_explanations(rows, kv)
    if args.no_explanations:
        print('  omitidas (usa scripts/gen-explanations.py después)')
    for r, e in zip(rows, expl):
        r['explanation'] = e

    merged = os.path.join(os.path.dirname(args.m1), 'merged_exam.pdf')
    paginas = [args.m1, args.m2] if args.pdf_order == 'm1m2' else [args.m2, args.m1]
    merge_pdfs(paginas, merged)
    slug = re.sub(r'[^a-z0-9]+', '-', f'{args.license}-{args.region}-{args.month}-{args.year}'.lower()).strip('-')
    region_slug = re.sub(r'[^a-z0-9]+', '-', args.region.lower()).strip('-')
    path = f'{args.license.lower()}/{region_slug}/{args.year}/{slug}.pdf'
    with open(merged, 'rb') as f:
        pdf_bytes = f.read()
    call(url, key, f'/storage/v1/object/exams/{path}', 'POST', raw=pdf_bytes, ctype='application/pdf')
    pdf_url = f'{url}/storage/v1/object/public/exams/{path}'
    print(f'PDF fusionado y subido: {path} ({len(pdf_bytes)//1024} KB)')

    exam = call(url, key, '/rest/v1/exams', 'POST', payload=[{
        'title': title, 'region': args.region, 'year': args.year, 'month': args.month,
        'pdf_url': pdf_url, 'license_type': args.license, 'is_active': True}])
    exam_id = exam[0]['id']
    print(f'examen creado: id={exam_id}')

    payload = [{'exam_id': exam_id, 'module': r['module'], 'question_text': r['question_text'],
                'options': r['options'], 'correct_index': r['correct_index'],
                'explanation': r['explanation'], 'image_url': None,
                'question_order': r['question_order'], 'license_type': args.license} for r in rows]
    ins = call(url, key, '/rest/v1/questions', 'POST', payload=payload)
    print(f'{len(ins)} preguntas insertadas')
    print(f'\nExamen {exam_id} listo · {pdf_url}')


if __name__ == '__main__':
    main()
