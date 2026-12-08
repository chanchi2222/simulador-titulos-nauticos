#!/usr/bin/env python3
"""
Sube a Supabase el reference_data del Almanaque Náutico generado por
scripts/almanac-reference.py y desmarca las preguntas que quedan resolubles.

Uso:
    python scripts/apply-almanac-reference.py almanac-reference.json
    python scripts/apply-almanac-reference.py almanac-reference.json --dry-run
"""
import argparse
import json
import os
import re
import urllib.request

SUPABASE_URL = os.environ.get('VITE_SUPABASE_URL', '').rstrip('/')
SUPABASE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')


def patch(path, payload):
    data = json.dumps(payload).encode()
    req = urllib.request.Request(SUPABASE_URL + path, data=data, method='PATCH',
                                 headers={'apikey': SUPABASE_KEY,
                                          'Authorization': 'Bearer ' + SUPABASE_KEY,
                                          'Content-Type': 'application/json',
                                          'Prefer': 'return=representation'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('json_file')
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()

    if not SUPABASE_URL or not SUPABASE_KEY:
        raise SystemExit('Faltan VITE_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY en el entorno')

    refs = json.load(open(args.json_file, encoding='utf-8'))
    print(f'{len(refs)} preguntas con datos en {args.json_file}')

    ok = 0
    for qid, ref in refs.items():
        if args.dry_run:
            print(f'  [dry] {qid} {ref.get("body"):<10} {ref.get("date")}')
            ok += 1
            continue
        rows = patch(f"/rest/v1/questions?id=eq.{qid}",
                     {'reference_data': ref, 'needs_material': None})
        if rows:
            ok += 1
            print(f'  ok {qid} {ref.get("body"):<10} {ref.get("date")}')
        else:
            print(f'  !! {qid}: no se actualizó ninguna fila')

    print(f'\n{ok}/{len(refs)} aplicadas' + (' (dry-run)' if args.dry_run else ''))


if __name__ == '__main__':
    main()
