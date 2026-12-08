#!/usr/bin/env python3
"""
Reconstruye las constantes armónicas de un puerto a partir de las predicciones
del IHM (2020+) y predice mareas de años anteriores, que no están publicadas.

Por qué: el Anuario de Mareas se publica solo en papel y no existe versión
digital anterior a 2020. Pero la predicción del IHM es armónica, así que con
sus propios datos 2020-2025 se puede ajustar el modelo y extrapolar a 2016-2019.

Modelo:  h(t) = Z0 + Σ [A_i·cos(ω_i·t) + B_i·sin(ω_i·t)]
         con ω_i en grados por hora solar media.

Validación: se ajusta con unos años y se predice un año NO usado en el ajuste,
comparando con la predicción oficial del IHM (RMSE en cm). Después se predice
la fecha objetivo y se contrasta con la respuesta correcta de la pregunta.

Uso:
    python scripts/tide-harmonic.py --port 42 --fetch 2020 2025
    python scripts/tide-harmonic.py --port 42 --fit
    python scripts/tide-harmonic.py --port 42 --predict 2016-04-06
"""
import argparse
import json
import math
import os
import time
import urllib.request
from datetime import date, timedelta

CACHE_DIR = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'tide_series')
API = 'https://ideihm.covam.es/api-ihm/getmarea?request=gettide&id={pid}&format=json&date={ymd}'

# Velocidades angulares (grados por hora solar media)
CONSTITUENTS = {
    'M2': 28.9841042, 'S2': 30.0000000, 'N2': 28.4397295, 'K2': 30.0821373,
    'K1': 15.0410686, 'O1': 13.9430356, 'P1': 14.9589314, 'Q1': 13.3986609,
    'M4': 57.9682084, 'MS4': 58.9841042,
}

EPOCH = date(2000, 1, 1)


def cache_path(pid):
    os.makedirs(CACHE_DIR, exist_ok=True)
    return os.path.join(CACHE_DIR, f'port_{pid}.json')


def fetch_day(pid, d, retries=2):
    url = API.format(pid=pid, ymd=d.strftime('%Y%m%d'))
    for attempt in range(retries + 1):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            with urllib.request.urlopen(req, timeout=20) as r:
                raw = r.read().decode('utf-8', 'ignore')
            if not raw.strip().startswith('{'):
                return None
            data = json.loads(raw)
            m = data.get('mareas') or {}
            tides = (m.get('datos') or {}).get('marea') or []
            if not tides:
                return None
            return {
                'port': m.get('puerto'),
                'tides': [{'hora': t['hora'], 'altura': float(t['altura']), 'tipo': t['tipo']}
                          for t in tides],
            }
        except Exception:
            if attempt < retries:
                time.sleep(0.5 * (attempt + 1))
    return None


def do_fetch(pid, y0, y1):
    path = cache_path(pid)
    series = json.load(open(path, encoding='utf-8')) if os.path.exists(path) else {}
    d = date(y0, 1, 1)
    end = date(y1, 12, 31)
    n_new = 0
    while d <= end:
        key = d.isoformat()
        if key not in series:
            res = fetch_day(pid, d)
            if res:
                series[key] = res
                n_new += 1
            time.sleep(0.05)
        d += timedelta(days=1)
    json.dump(series, open(path, 'w', encoding='utf-8'))
    print(f'puerto {pid}: {len(series)} días en caché ({n_new} nuevos)')


def hours_since_epoch(d, hora):
    h, m = hora.split(':')
    dt = d - EPOCH
    return dt.days * 24 + int(h) + int(m) / 60


def samples(series, y0, y1):
    out = []
    for key, val in series.items():
        y = int(key[:4])
        if not (y0 <= y <= y1):
            continue
        d = date.fromisoformat(key)
        for t in val['tides']:
            out.append((hours_since_epoch(d, t['hora']), t['altura']))
    out.sort()
    return out


def fit(pts, constituents=None):
    """Mínimos cuadrados con las componentes armónicas elegidas."""
    keys = list(constituents or CONSTITUENTS)
    rows = []
    rhs = []
    for t, h in pts:
        row = [1.0]
        for k in keys:
            w = math.radians(CONSTITUENTS[k] * t)
            row.append(math.cos(w))
            row.append(math.sin(w))
        rows.append(row)
        rhs.append(h)
    coef = _lstsq(rows, rhs)
    model = {'z0': coef[0], 'const': {}}
    for i, k in enumerate(keys):
        model['const'][k] = {'a': coef[1 + 2 * i], 'b': coef[2 + 2 * i]}
    return model


def _lstsq(A, b):
    """Eliminación de Gauss con pivotaje sobre las ecuaciones normales."""
    n = len(A[0])
    ata = [[sum(A[r][i] * A[r][j] for r in range(len(A))) for j in range(n)] for i in range(n)]
    atb = [sum(A[r][i] * b[r] for r in range(len(A))) for i in range(n)]
    for col in range(n):
        piv = max(range(col, n), key=lambda r: abs(ata[r][col]))
        ata[col], ata[piv] = ata[piv], ata[col]
        atb[col], atb[piv] = atb[piv], atb[col]
        pv = ata[col][col]
        if abs(pv) < 1e-12:
            continue
        for j in range(col, n):
            ata[col][j] /= pv
        atb[col] /= pv
        for r in range(n):
            if r == col:
                continue
            f = ata[r][col]
            if f == 0:
                continue
            for j in range(col, n):
                ata[r][j] -= f * ata[col][j]
            atb[r] -= f * atb[col]
    return atb


def predict(model, d, hora):
    t = hours_since_epoch(d, hora)
    h = model['z0']
    for k, ab in model['const'].items():
        w = math.radians(CONSTITUENTS[k] * t)
        h += ab['a'] * math.cos(w) + ab['b'] * math.sin(w)
    return h


def rmse(model, pts):
    if not pts:
        return None
    err = []
    for t, obs in pts:
        d = EPOCH + timedelta(days=int(t // 24))
        hora = f"{int(t % 24):02d}:{int((t % 1) * 60):02d}"
        err.append(predict(model, d, hora) - obs)
    return math.sqrt(sum(e * e for e in err) / len(err)) * 100  # cm


def extrema(model, d, step_min=2):
    """Pleamares y bajamares del día, como los daría la tabla del Anuario."""
    vals = []
    mins = 0
    while mins <= 24 * 60:
        hora = f"{mins // 60:02d}:{mins % 60:02d}"
        vals.append((mins, predict(model, d, hora)))
        mins += step_min
    out = []
    for i in range(1, len(vals) - 1):
        m, h = vals[i]
        if h >= vals[i - 1][1] and h > vals[i + 1][1]:
            out.append(('pleamar', m, h))
        elif h <= vals[i - 1][1] and h < vals[i + 1][1]:
            out.append(('bajamar', m, h))
    return out


def tide_table(model, d):
    return [{'hora': f'{m // 60:02d}:{m % 60:02d}', 'altura': round(h, 3), 'tipo': t}
            for t, m, h in extrema(model, d)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--port', type=int, required=True)
    ap.add_argument('--fetch', nargs=2, type=int, metavar=('Y0', 'Y1'))
    ap.add_argument('--fit', action='store_true')
    ap.add_argument('--fit-until', type=int, default=2023)
    ap.add_argument('--predict', nargs='+', metavar='YYYY-MM-DD')
    args = ap.parse_args()

    if args.fetch:
        do_fetch(args.port, *args.fetch)
        return

    series = json.load(open(cache_path(args.port), encoding='utf-8'))
    train = samples(series, 2020, args.fit_until)
    test = samples(series, args.fit_until + 1, 2030)
    print(f'puerto {args.port}: {len(train)} puntos de ajuste, {len(test)} de validación')

    model = fit(train)
    print(f'  RMSE en el propio ajuste: {rmse(model, train):.2f} cm')
    if test:
        print(f'  RMSE en años NO usados ({args.fit_until+1}+): {rmse(model, test):.2f} cm')

    if args.predict:
        for iso in args.predict:
            d = date.fromisoformat(iso)
            amps = []
            for k, ab in model['const'].items():
                amps.append((math.hypot(ab['a'], ab['b']), k))
            amps.sort(reverse=True)
            print(f'  {iso}: Z0={model["z0"]:.3f} m  '
                  f'constituyentes dominantes: '
                  + ', '.join(f'{k}={a*100:.1f}cm' for a, k in amps[:4]))


if __name__ == '__main__':
    main()
