#!/usr/bin/env python3
"""
Revisa con un LLM (TokenRouter por defecto) las respuestas y explicaciones ya
importadas, y deja un informe en JSON.

No cambia nada en la base de datos: solo señala lo que huele mal para que una
persona lo mire. Es el control de calidad barato después de importar.

Uso
    python scripts/qa-explanations.py --exam 1780 [--batch 5] [--out qa.json]
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

PROVIDERS = [
    ('tokenrouter', 'https://api.tokenrouter.com/v1/chat/completions',
     'HERMES_PROVIDER_TOKENROUTER_F043DF95_API_KEY', 'deepseek/deepseek-v4.1-flash-1017-free'),
    ('groq', 'https://api.groq.com/openai/v1/chat/completions', 'GROQ_API_KEY', 'qwen/qwen3.8-27b'),
]


def load_env():
    kv = dict(re.findall(r'^([A-Z_]+)=(.+)$', open(os.path.join(ROOT, '.env'), encoding='utf-8').read(), re.M))
    henv = os.path.join(os.path.expanduser('~'), 'AppData', 'Local', 'hermes', '.env')
    if os.path.exists(henv):
        for k, v in re.findall(r'^([A-Za-z0-9_]+)\s*=\s*(.+)$', open(henv, encoding='utf-8').read(), re.M):
            kv.setdefault(k, v)
    for k, v in os.environ.items():
        if k.endswith('_API_KEY'):
            kv.setdefault(k, v)
    return kv


def sb(kv, path):
    req = urllib.request.Request(kv['VITE_SUPABASE_URL'].strip('"').rstrip('/') + path,
                                 headers={'apikey': kv['SUPABASE_SERVICE_ROLE_KEY'].strip('"'),
                                          'Authorization': 'Bearer ' + kv['SUPABASE_SERVICE_ROLE_KEY'].strip('"')})
    return json.loads(urllib.request.urlopen(req, timeout=90).read())


def ask(kv, prompt, max_tokens=2500):
    last = None
    for nombre, url, keyname, model in PROVIDERS:
        key = kv.get(keyname, '').strip('"')
        if not key:
            continue
        body = json.dumps({'model': model, 'messages': [{'role': 'user', 'content': prompt}],
                           'max_tokens': max_tokens}).encode()
        req = urllib.request.Request(url, data=body, headers={
            'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=240) as r:
                return json.loads(r.read())['choices'][0]['message']['content'], nombre
        except Exception as e:
            last = f'{nombre}: {e}'
            print(f'    {last}', flush=True)
    raise RuntimeError(last or 'sin proveedor')


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--exam', type=int, required=True)
    ap.add_argument('--batch', type=int, default=5)
    ap.add_argument('--out', default='qa-report.json')
    args = ap.parse_args()

    kv = load_env()
    cols = 'question_order,module,question_text,options,correct_index,explanation'
    qs = sb(kv, f'/rest/v1/questions?select={cols}&exam_id=eq.{args.exam}&order=question_order')
    print(f'{len(qs)} preguntas del examen {args.exam}', flush=True)

    avisos = []
    for i in range(0, len(qs), args.batch):
        chunk = qs[i:i + args.batch]
        items = [{'n': j + 1, 'pregunta': q['question_text'][:400], 'opciones': q['options'],
                  'marcada_correcta': 'ABCD'[q['correct_index']],
                  'texto_marcado': q['options'][q['correct_index']],
                  'explicacion': q['explanation']} for j, q in enumerate(chunk)]
        prompt = ('Eres examinador de titulaciones náuticas de recreo (España). Revisa cada pregunta: '
                  'te doy la opción marcada como correcta y una explicación. Devuelve SOLO los casos '
                  'con algún problema, en este JSON: '
                  '[{"n":3,"respuesta_ok":false,"explicacion_ok":true,"nota":"..."}]. '
                  'Si una pregunta está bien, NO la incluyas. Sé estricto con los datos náuticos, '
                  'no con el estilo. Si no hay problemas, devuelve [].\n\n'
                  + json.dumps(items, ensure_ascii=False))
        try:
            txt, prov = ask(kv, prompt)
            m = re.search(r'\[.*\]', txt, re.S)
            got = json.loads(m.group(0)) if m else []
            for g in got:
                orden = chunk[int(g['n']) - 1]['question_order']
                avisos.append({'orden': orden, **g})
                print(f'  ⚠️  P{orden}: {g.get("nota", "")[:120]}', flush=True)
            print(f'  {i+1}-{i+len(chunk)}: {len(got)} avisos ({prov})', flush=True)
        except Exception as e:
            print(f'  {i+1}-{i+len(chunk)}: FALLO {e}', flush=True)
        with open(os.path.join(ROOT, args.out), 'w', encoding='utf-8') as f:
            json.dump(avisos, f, ensure_ascii=False, indent=1)
        time.sleep(1)

    print(f'\n{len(avisos)} avisos en total → {args.out}', flush=True)
    for a in avisos:
        print(f'  P{a["orden"]}: resp_ok={a.get("respuesta_ok")} expl_ok={a.get("explicacion_ok")} · {a.get("nota","")[:150]}')


if __name__ == '__main__':
    main()
