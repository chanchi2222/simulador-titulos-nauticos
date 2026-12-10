#!/usr/bin/env python3
"""
Genera las explicaciones de un examen ya importado, una pregunta por llamada.

Por qué así y no pidiendo 10 de golpe: el modelo de TokenRouter razona antes de
contestar, y con varias preguntas en el mismo prompt se queda sin presupuesto y
devuelve `content` vacío. Una por llamada, con `thinking` desactivado, escribe.

Cada explicación se graba en la base de datos en cuanto llega, así que el script
se puede relanzar: se salta las preguntas que ya la tienen.

Uso
    python scripts/gen-explanations.py --exam 1781 [--workers 4]
"""
import argparse
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
API = 'https://api.tokenrouter.com/v1/chat/completions'
MODEL = 'deepseek/deepseek-v4.1-flash-1017-free'
KEYNAME = 'HERMES_PROVIDER_TOKENROUTER_F043DF95_API_KEY'


def load_env():
    kv = dict(re.findall(r'^([A-Z_]+)=(.+)$', open(os.path.join(ROOT, '.env'), encoding='utf-8').read(), re.M))
    henv = os.path.join(os.path.expanduser('~'), 'AppData', 'Local', 'hermes', '.env')
    if os.path.exists(henv):
        for k, v in re.findall(r'^([A-Za-z0-9_]+)\s*=\s*(.+)$', open(henv, encoding='utf-8').read(), re.M):
            kv.setdefault(k, v)
    return kv


def sb(kv, path, method='GET', payload=None):
    key = kv['SUPABASE_SERVICE_ROLE_KEY'].strip('"')
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(kv['VITE_SUPABASE_URL'].strip('"').rstrip('/') + path, data=data,
                                 method=method,
                                 headers={'apikey': key, 'Authorization': 'Bearer ' + key,
                                          'Content-Type': 'application/json',
                                          'Prefer': 'return=minimal'})
    with urllib.request.urlopen(req, timeout=90) as r:
        body = r.read()
        return json.loads(body) if body else None


def explicar(kv, q, intentos=4):
    opciones = ' / '.join(f"{'ABCD'[i]}) {o}" for i, o in enumerate(q['options']))
    prompt = ("Eres profesor de Capitán de Yate (España). La respuesta correcta de esta pregunta "
              f"ya está verificada: es la {'ABCD'[q['correct_index']]}. Escribe UNA explicación de "
              "una o dos frases, en español, que explique por qué esa opción es la correcta. No "
              "cambies la respuesta y no inventes cifras que no aparezcan en el enunciado.\n\n"
              f"Pregunta: {q['question_text'][:900]}\nOpciones: {opciones}\n"
              "Devuelve solo el texto de la explicación, sin comillas ni etiquetas.")
    key = kv.get(KEYNAME, '').strip('"')
    for n in range(intentos):
        body = json.dumps({'model': MODEL, 'messages': [{'role': 'user', 'content': prompt}],
                           'max_tokens': 1200,
                           'chat_template_kwargs': {'thinking': False}}).encode()
        req = urllib.request.Request(API, data=body, headers={
            'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=200) as r:
                d = json.loads(r.read())
            txt = (d['choices'][0]['message'].get('content') or '').strip()
            txt = re.sub(r'^["\u201c]|["\u201d]$', '', txt).strip()
            if len(txt) > 30:
                return q['id'], txt
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(20 + 10 * n)
        except Exception:
            pass
        time.sleep(4)
    return q['id'], None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--exam', type=int, required=True)
    ap.add_argument('--workers', type=int, default=4)
    args = ap.parse_args()

    kv = load_env()
    cols = 'id,question_order,module,question_text,options,correct_index,explanation'
    qs = sb(kv, f'/rest/v1/questions?select={cols}&exam_id=eq.{args.exam}&order=question_order')
    pend = [q for q in qs if not (q.get('explanation') or '').strip()]
    print(f'{len(qs)} preguntas · {len(qs) - len(pend)} ya con explicación · {len(pend)} pendientes',
          flush=True)

    hechas = 0
    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        futs = {pool.submit(explicar, kv, q): q for q in pend}
        for f in as_completed(futs):
            q = futs[f]
            qid, txt = f.result()
            if not txt:
                print(f"  ✗ P{q['question_order']}: sin explicación", flush=True)
                continue
            sb(kv, f"/rest/v1/questions?id=eq.{qid}", 'PATCH', {'explanation': txt})
            hechas += 1
            print(f"  ✓ P{q['question_order']}: {txt[:80]}", flush=True)

    print(f'\n{hechas}/{len(pend)} explicaciones escritas', flush=True)
    if hechas < len(pend):
        sys.exit(2)


if __name__ == '__main__':
    main()
