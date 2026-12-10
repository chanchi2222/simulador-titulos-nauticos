#!/usr/bin/env python3
"""
Adjunta la página del Almanaque Náutico a las preguntas de astronomía, para que
la app pueda mostrarla dentro del enunciado (`reference_data`).

Cada pregunta que necesita el almanaque trae su fecha en el texto («el 14 de
abril de 2025…», «el 8 de julio de 2025…»). El script la lee, localiza la página
diaria en el PDF del almanaque de ese año y guarda las 24 filas horarias del Sol
(hora UT, horario de Greenwich y declinación). La app las pinta con
`buildAlmanacBlock` en js/exam.js.

El PDF se descarga del bucket `nautica-documentacion` (carpeta
`almanaque-perseis/`), que es privado: se pide con la clave de servicio.

Uso
    python scripts/attach-almanac.py --exam 1781 --dry-run
    python scripts/attach-almanac.py --exam 1781 [--only 13,16,17]
"""
import argparse
import importlib.util
import json
import os
import re
import sys
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMP = os.environ.get('TEMP') or os.environ.get('TMPDIR') or '.'

spec = importlib.util.spec_from_file_location('almanac', os.path.join(ROOT, 'scripts', 'almanac-reference.py'))
assert spec and spec.loader, 'no puedo cargar almanac-reference.py'
almanac = importlib.util.module_from_spec(spec)
spec.loader.exec_module(almanac)


def load_env():
    kv = dict(re.findall(r'^([A-Z_]+)=(.+)$', open(os.path.join(ROOT, '.env'), encoding='utf-8').read(), re.M))
    return {k: v.strip('"').strip("'") for k, v in kv.items()}


def sb(kv, path, method='GET', payload=None):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(kv['VITE_SUPABASE_URL'].rstrip('/') + path, data=data, method=method,
                                 headers={'apikey': kv['SUPABASE_SERVICE_ROLE_KEY'],
                                          'Authorization': 'Bearer ' + kv['SUPABASE_SERVICE_ROLE_KEY'],
                                          'Content-Type': 'application/json',
                                          'Prefer': 'return=representation'})
    with urllib.request.urlopen(req, timeout=90) as r:
        body = r.read()
        return json.loads(body) if body else None


def almanaque_pdf(kv, year):
    """Descarga (una vez) el PDF del año y devuelve el lector de pypdf."""
    from pypdf import PdfReader
    dest = os.path.join(TEMP, f'almanaque-{year}.pdf')
    if not os.path.exists(dest):
        url = (kv['VITE_SUPABASE_URL'].rstrip('/')
               + f'/storage/v1/object/authenticated/nautica-documentacion/'
                 f'almanaque-perseis/almanaque-perseis-{year}.pdf')
        req = urllib.request.Request(url, headers={'apikey': kv['SUPABASE_SERVICE_ROLE_KEY'],
                                                   'Authorization': 'Bearer ' + kv['SUPABASE_SERVICE_ROLE_KEY']})
        data = urllib.request.urlopen(req, timeout=240).read()
        open(dest, 'wb').write(data)
        print(f'  almanaque {year}: descargado ({len(data)//1024} KB)')
    return PdfReader(dest)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--exam', type=int, required=True)
    ap.add_argument('--only', help='órdenes separados por comas (por defecto, todas las que llevan almanaque)')
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()

    kv = load_env()
    cols = 'id,question_order,question_text,needs_material,reference_data'
    qs = sb(kv, f'/rest/v1/questions?select={cols}&exam_id=eq.{args.exam}&order=question_order')
    solo = {int(x) for x in args.only.split(',')} if args.only else None

    pend = [q for q in qs
            if (solo and q['question_order'] in solo)
            or (not solo and q.get('needs_material') == 'almanaque' and not q.get('reference_data'))]
    print(f'{len(pend)} preguntas por procesar')

    lectores = {}
    hechas = 0
    for q in pend:
        dt = almanac.parse_datetime(q['question_text'], 2025)
        if not dt:
            print(f"  P{q['question_order']}: no encuentro la fecha en el enunciado")
            continue
        year, month, day = dt[0], dt[1], dt[2]
        if year not in lectores:
            lectores[year] = almanaque_pdf(kv, year)
        filas = almanac.sun_day_rows(lectores[year], year, month, day)
        if not filas:
            print(f"  P{q['question_order']}: sin página del {day:02d}/{month:02d}/{year}")
            continue
        datos = {'type': 'almanac', 'year': year, 'date': f'{year}-{month:02d}-{day:02d}',
                 'body': 'sun', 'source': f'Almanaque Náutico Perseis {year}',
                 'hourly': [{'h': f['h'], 'gha': round(f['gha'], 4), 'dec': round(f['dec'], 4)}
                            for f in filas]}
        print(f"  P{q['question_order']}: {datos['date']} · hG 0h {filas[0]['gha']:.2f}° · "
              f"Dec {filas[0]['dec']:+.2f}°")
        if not args.dry_run:
            sb(kv, f"/rest/v1/questions?id=eq.{q['id']}", 'PATCH', {'reference_data': datos})
        hechas += 1

    print(f'\n{hechas}/{len(pend)} ' + ('preparadas (dry-run)' if args.dry_run else 'adjuntadas'))


if __name__ == '__main__':
    main()
