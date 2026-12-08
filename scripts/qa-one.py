#!/usr/bin/env python3
"""
Revisión pregunta a pregunta, resumible: cada resultado se añade al JSONL en
cuanto llega, así un timeout o un 429 no tira lo ya revisado.

Una llamada por pregunta (el modelo de TokenRouter devuelve `content` vacío si
le metes varias y se engancha razonando) y se puede relanzar tal cual: las
preguntas ya presentes en el JSONL se saltan.

Uso
    python scripts/qa-one.py --exam 1780 [--workers 4] [--out qa-lines.jsonl]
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
LINEA = re.compile(r'^\s*1\s*\|\s*(OK|MAL)\s*\|?\s*(.*)$', re.I)


def load_env():
    kv = dict(re.findall(r'^([A-Z_]+)=(.+)$', open(os.path.join(ROOT, '.env'), encoding='utf-8').read(), re.M))
    henv = os.path.join(os.path.expanduser('~'), 'AppData', 'Local', 'hermes', '.env')
    if os.path.exists(henv):
        for k, v in re.findall(r'^([A-Za-z0-9_]+)\s*=\s*(.+)$', open(henv, encoding='utf-8').read(), re.M):
            kv.setdefault(k, v)
    return kv


def revisar(kv, q, intentos=5):
    opciones = ' / '.join(f"{'ABCD'[i]}) {o}" for i, o in enumerate(q['options']))
    prompt = ("Eres examinador de titulaciones náuticas de recreo (España). Revisa si la opción "
              "marcada es realmente la correcta y si la explicación es correcta. Sé estricto con "
              "los datos náuticos, no con el estilo.\n\n"
              f"Pregunta: {q['question_text'][:900]}\nOpciones: {opciones}\n"
              f"Marcada correcta: {'ABCD'[q['correct_index']]}) {q['options'][q['correct_index']]}\n"
              f"Explicación dada: {q['explanation']}\n\n"
              "Responde UNA sola línea, sin nada más:  1|OK  o  1|MAL|<motivo breve>")
    key = kv.get(KEYNAME, '').strip('"')
    for n in range(intentos):
        body = json.dumps({'model': MODEL, 'messages': [{'role': 'user', 'content': prompt}],
                           'max_tokens': 2500,
                           'chat_template_kwargs': {'thinking': False}}).encode()
        req = urllib.request.Request(API, data=body, headers={
            'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'})
        try:
            with urllib.request.urlopen(req, timeout=200) as r:
                d = json.loads(r.read())
            txt = (d['choices'][0]['message'].get('content') or '').strip()
            m = LINEA.match(txt) or LINEA.search(txt)
            if m:
                return {'orden': q['question_order'], 'estado': m.group(1).upper(),
                        'nota': (m.group(2) or '').strip()}
        except urllib.error.HTTPError as e:
            if e.code == 429:
                time.sleep(20 + 10 * n)
        except Exception:
            pass
        time.sleep(4)
    return {'orden': q['question_order'], 'estado': 'SIN_DATO', 'nota': ''}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--exam', type=int, required=True)
    ap.add_argument('--workers', type=int, default=4)
    ap.add_argument('--out', default='qa-lines.jsonl')
    args = ap.parse_args()

    kv = load_env()
    key = kv['SUPABASE_SERVICE_ROLE_KEY'].strip('"')
    url = kv['VITE_SUPABASE_URL'].strip('"').rstrip('/')
    cols = 'question_order,question_text,options,correct_index,explanation'
    req = urllib.request.Request(f'{url}/rest/v1/questions?select={cols}&exam_id=eq.{args.exam}'
                                 f'&order=question_order',
                                 headers={'apikey': key, 'Authorization': 'Bearer ' + key})
    qs = json.loads(urllib.request.urlopen(req, timeout=90).read())

    path = os.path.join(ROOT, args.out)
    hechas = set()
    if os.path.exists(path):
        for line in open(path, encoding='utf-8'):
            try:
                hechas.add(json.loads(line)['orden'])
            except Exception:
                pass
    pend = [q for q in qs if q['question_order'] not in hechas]
    print(f'{len(qs)} preguntas · {len(hechas)} ya revisadas · {len(pend)} pendientes', flush=True)

    with open(path, 'a', encoding='utf-8') as out, ThreadPoolExecutor(max_workers=args.workers) as pool:
        futs = {pool.submit(revisar, kv, q): q['question_order'] for q in pend}
        for f in as_completed(futs):
            r = f.result()
            out.write(json.dumps(r, ensure_ascii=False) + '\n')
            out.flush()
            marca = 'OK ' if r['estado'] == 'OK' else '⚠️ '
            print(f"  {marca}P{r['orden']}: {r['estado']} {r['nota'][:110]}", flush=True)

    # el fichero puede haberse escrito en varios formatos si se relanzó el
    # script a la vez que otra herramienta lo reescribía: se decodifica objeto a
    # objeto en vez de asumir una línea = un JSON
    txt = open(path, encoding='utf-8').read()
    dec, pos, filas = json.JSONDecoder(), 0, []
    while pos < len(txt):
        while pos < len(txt) and txt[pos] in ' \r\n\t,':
            pos += 1
        if pos >= len(txt):
            break
        try:
            obj, pos = dec.raw_decode(txt, pos)
            filas.extend(obj if isinstance(obj, list) else [obj])
        except json.JSONDecodeError:
            pos += 1
    por = {f['orden']: f for f in filas}
    mal = [f for f in por.values() if f['estado'] == 'MAL']
    sin = [f['orden'] for f in por.values() if f['estado'] == 'SIN_DATO']
    ok = len([f for f in por.values() if f['estado'] == 'OK'])
    print(f'\n{len(por)}/{len(qs)} revisadas · {ok} OK · {len(mal)} con pegas · '
          f'{len(sin)} sin dato {sin or ""}')
    for f in mal:
        print(f"  P{f['orden']}: {f['nota'][:160]}")
    if len(por) < len(qs) or sin:
        sys.exit(2)


if __name__ == '__main__':
    main()
