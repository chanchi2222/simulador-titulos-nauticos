#!/usr/bin/env python3
"""
Importa un examen con respuestas marcadas en rojo a Supabase, de forma
determinista: el texto del PDF da enunciado y opciones, y el color rojo da la
respuesta correcta (ver scripts/extract-exam-red.py, que explica por qué el
importador LLM no sirve para esto).

Uso
    python scripts/import-exam-doc.py --file examen.pdf --region "Comunitat Valenciana" \
        --year 2025 --month Noviembre --license PY --title "..." --dry-run
    ... --upload
"""
import argparse
import json
import os
import re
import sys
import urllib.request

import fitz

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib import import_module
_red = import_module('extract-exam-red'.replace('-', '_')) if False else None

LETTERS = ('A', 'B', 'C', 'D')
RED_MIN_SHARE = 0.60


# ── Extracción ──────────────────────────────────────────────────────────────

def is_red(color):
    r = (color >> 16) & 0xFF
    g = (color >> 8) & 0xFF
    b = color & 0xFF
    return r > 120 and g < 120 and b < 120


def page_rows(page, tol=3.0):
    spans = []
    for block in page.get_text('dict')['blocks']:
        for line in block.get('lines', []):
            for span in line.get('spans', []):
                if span.get('text', '').strip():
                    spans.append(span)
    rows = []
    for s in sorted(spans, key=lambda s: (round(s['bbox'][1], 1), s['bbox'][0])):
        for row in rows:
            if abs(row['y'] - s['bbox'][1]) <= tol:
                row['spans'].append(s)
                break
        else:
            rows.append({'y': s['bbox'][1], 'spans': [s]})
    for row in rows:
        row['spans'].sort(key=lambda s: s['bbox'][0])
    return sorted(rows, key=lambda r: r['y'])


NUM = re.compile(r'^(\d{1,2})\.?$')
OPT = re.compile(r'^([A-D])$')


def parse(pdf):
    doc = fitz.open(pdf)
    questions = []
    cur = None
    for page in doc:
        for row in page_rows(page):
            spans = row['spans']
            first = spans[0]
            text0 = first['text'].strip()
            m = NUM.match(text0)
            # marcador de pregunta: número solo, a la izquierda
            if m and first['bbox'][0] < 90:
                cur = {'number': int(m.group(1)), 'stem': [], 'options': [], 'reds': []}
                questions.append(cur)
                cur['stem'].append(' '.join(s['text'].strip() for s in spans[1:]).strip())
                continue
            if cur is None:
                continue
            if text0 in LETTERS and (first['bbox'][2] - first['bbox'][0]) < 22:
                opt_text = ' '.join(s['text'].strip() for s in spans
                                    if s['bbox'][0] > first['bbox'][2] - 1).strip()
                red = tot = 0
                for s in spans:
                    if s['bbox'][0] < first['bbox'][2] - 1:
                        continue
                    n = len(s['text'].strip())
                    if not n:
                        continue
                    tot += n
                    if is_red(s['color']):
                        red += n
                cur['options'].append(opt_text)
                cur['reds'].append(red / tot if tot else 0.0)
            elif not cur['options']:
                cur['stem'].append(' '.join(s['text'].strip() for s in spans).strip())
    doc.close()

    out = []
    for q in questions:
        if len(q['options']) != 4:
            continue
        reds = [i for i, r in enumerate(q['reds']) if r >= RED_MIN_SHARE]
        answer = reds[0] if len(reds) == 1 else None
        stem = ' '.join(t for t in q['stem'] if t).strip()
        stem = re.sub(r'\s+', ' ', stem)
        out.append({'number': q['number'], 'stem': stem,
                    'options': [re.sub(r'\s+', ' ', o).strip() for o in q['options']],
                    'correct_index': answer})
    return out


METEORO = re.compile(r'meteorolog|viento|borrasca|niebla|ola\b|presi[oó]n atmosf|nube|'
                     r'mar de fondo|corriente|anticicl|gradiente|humedad|fetch|temporal', re.I)


def module_of(text):
    return 'Meteorología' if METEORO.search(text) else 'Seguridad en la mar'


# ── Supabase ────────────────────────────────────────────────────────────────

def env():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    raw = open(os.path.join(root, '.env'), encoding='utf-8').read()
    kv = dict(re.findall(r'^([A-Z_]+)=(.+)$', raw, re.M))
    return (kv['VITE_SUPABASE_URL'].strip('"').rstrip('/'),
            kv['SUPABASE_SERVICE_ROLE_KEY'].strip('"'))


def call(url, key, path, method='GET', payload=None, raw=None, ctype='application/json'):
    data = raw if raw is not None else (json.dumps(payload).encode() if payload is not None else None)
    req = urllib.request.Request(url + path, data=data, method=method,
                                 headers={'apikey': key, 'Authorization': 'Bearer ' + key,
                                          'Content-Type': ctype, 'Prefer': 'return=representation'})
    with urllib.request.urlopen(req, timeout=120) as r:
        body = r.read()
        return json.loads(body) if body else None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--file', required=True)
    ap.add_argument('--region', required=True)
    ap.add_argument('--year', type=int, required=True)
    ap.add_argument('--month', required=True)
    ap.add_argument('--license', default='PY')
    ap.add_argument('--title')
    ap.add_argument('--dry-run', action='store_true')
    ap.add_argument('--upload', action='store_true')
    args = ap.parse_args()

    qs = parse(args.file)
    ok = [q for q in qs if q['correct_index'] is not None]
    print(f"{len(qs)} preguntas extraídas · {len(ok)} con respuesta roja clara")
    mods = {}
    for q in qs:
        q['module'] = module_of(q['stem'] + ' ' + ' '.join(q['options']))
        mods[q['module']] = mods.get(q['module'], 0) + 1
    print("módulos:", mods)
    for q in qs[:3]:
        print(f"\n  {q['number']}. {q['stem'][:110]}")
        for i, o in enumerate(q['options']):
            print(f"     {'ABCD'[i]}) {o[:70]}{'  ←' if i == q['correct_index'] else ''}")

    if len(ok) != len(qs):
        print(f"\n⚠️  {len(qs)-len(ok)} preguntas sin respuesta clara: no se sube nada.")
        return

    if args.dry_run or not args.upload:
        print("\n(dry-run: no se sube nada)")
        return

    url, key = env()
    title = args.title or f"{args.license} - {args.region} - {args.month} {args.year}"

    # 1) PDF al bucket
    fname = os.path.basename(args.file)
    slug = re.sub(r'[^a-z0-9]+', '-', f"{args.license}-{args.region}-{args.month}-{args.year}".lower()).strip('-')
    path = f"{args.license.lower()}/valenciana/{args.year}/{slug}.pdf"
    with open(args.file, 'rb') as f:
        pdf_bytes = f.read()
    try:
        call(url, key, f"/storage/v1/object/exams/{path}", 'POST', raw=pdf_bytes, ctype='application/pdf')
        print(f"PDF subido: exams/{path}")
    except Exception as e:
        print(f"aviso subiendo PDF: {e}")
    pdf_url = f"{url}/storage/v1/object/public/exams/{path}"

    # 2) Examen
    exam = call(url, key, "/rest/v1/exams", 'POST', payload=[{
        'title': title, 'region': args.region, 'year': args.year, 'month': args.month,
        'pdf_url': pdf_url, 'license_type': args.license, 'is_active': True,
    }])
    exam_id = exam[0]['id']
    print(f"examen creado: id={exam_id} · {title}")

    # 3) Preguntas
    rows = [{
        'exam_id': exam_id,
        'module': q['module'],
        'question_text': q['stem'],
        'options': q['options'],
        'correct_index': q['correct_index'],
        'explanation': None,
        'image_url': None,
        'question_order': q['number'],
        'license_type': args.license,
    } for q in qs]
    ins = call(url, key, "/rest/v1/questions", 'POST', payload=rows)
    print(f"{len(ins)} preguntas insertadas")
    print(f"\nExamen {exam_id} listo: {pdf_url}")


if __name__ == '__main__':
    main()
