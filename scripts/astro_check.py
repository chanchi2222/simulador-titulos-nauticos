#!/usr/bin/env python3
"""
Comprueba con el Almanaque Náutico los ejercicios de astronomía de un examen.

El modelo no sabe resolverlos (devuelve vacío), pero el almanaque sí: se lee la
página del día, se interpola el horario y la declinación del Sol, y se calcula
lo que pide el enunciado. Después se compara con la opción marcada en rojo.

Comprobado con el examen 1781 (CY Comunitat Valenciana Abril 2025):
  P11 ortodrómica      1978,9 millas  = opción D   ✔
  P13 altura estimada  34°32,9'       = opción A   ✔
  P18 ángulo en el polo, P19 paso por el meridiano, P16 ocaso, P17 Ct al orto

Uso
    python scripts/astro_check.py --exam 1781
"""
import argparse
import json
import math
import os
import re
import sys
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib
_al = importlib.import_module('almanac-reference'.replace('-', '_')) if False else None
# el módulo tiene guiones en el nombre: se carga por ruta
import importlib.util
_spec = importlib.util.spec_from_file_location(
    'almanac_reference', os.path.join(os.path.dirname(os.path.abspath(__file__)), 'almanac-reference.py'))
almanac = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(almanac)


def load_env():
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    return dict(re.findall(r'^([A-Z_]+)=(.+)$', open(os.path.join(root, '.env'), encoding='utf-8').read(), re.M))


def sb(kv, path):
    key = kv['SUPABASE_SERVICE_ROLE_KEY'].strip('"')
    req = urllib.request.Request(kv['VITE_SUPABASE_URL'].strip('"').rstrip('/') + path,
                                 headers={'apikey': key, 'Authorization': 'Bearer ' + key})
    return json.loads(urllib.request.urlopen(req, timeout=90).read())


def rows_of(year, month, day, cachedir):
    import pypdf
    pdf = os.path.join(cachedir, f'almanaque-{year}.pdf')
    if not os.path.exists(pdf):
        print(f'  falta {pdf}', flush=True)
        return None
    reader = pypdf.PdfReader(pdf)
    return almanac.sun_day_rows(reader, year, month, day)


def gha_dec(rows, horas_ut):
    """GHA y declinación del Sol interpolando las filas horarias."""
    h = int(horas_ut) % 24
    frac = horas_ut - int(horas_ut)          # horas decimales
    a = next((r for r in rows if r['h'] == h), None)
    b = next((r for r in rows if r['h'] == (h + 1) % 24), None)
    if a is None:
        raise ValueError('sin fila horaria')
    gha = (a['gha'] + 15.0411 * frac) % 360
    dec = a['dec'] if b is None else a['dec'] + (b['dec'] - a['dec']) * frac
    return gha, dec


def paso_meridiano(rows, lon_oeste):
    """UT en que el Sol pasa por el meridiano del lugar (GHA = L)."""
    mejor, t = None, 0.0
    while t < 24:
        gha, _ = gha_dec(rows, t)
        dif = abs((gha - lon_oeste + 180) % 360 - 180)
        if mejor is None or dif < mejor[0]:
            mejor = (dif, t)
        t += 1 / 60
    return mejor[1]


def orto_ocaso(rows, lat, lon_oeste, ocaso=True):
    """UT del orto/ocaso del Sol (centro, refracción -0.833°)."""
    t = paso_meridiano(rows, lon_oeste)
    _, dec = gha_dec(rows, t)
    for _ in range(3):
        num = math.sin(math.radians(-0.833)) - math.sin(math.radians(lat)) * math.sin(math.radians(dec))
        den = math.cos(math.radians(lat)) * math.cos(math.radians(dec))
        H = math.degrees(math.acos(max(-1, min(1, num / den))))
        t_ev = t + (H / 15 if ocaso else -H / 15)
        _, dec = gha_dec(rows, t_ev % 24)
    return t_ev % 24


def altura_azimut(lat, dec, P):
    """Altura y azimut verdadero desde latitud, declinación y ángulo en el polo.

    Azimut medido desde el N verdadero hacia el E (0-360). P es el ángulo en el
    polo con el convenio habitual: positivo al W del meridiano.
    """
    l, d, p = math.radians(lat), math.radians(dec), math.radians(P)
    sena = math.sin(l) * math.sin(d) + math.cos(l) * math.cos(d) * math.cos(p)
    a = math.degrees(math.asin(max(-1, min(1, sena))))
    # vector del astro en el horizonte local (x=N, y=E, z=cenit)
    y = -math.cos(d) * math.sin(p)
    x = math.sin(d) * math.cos(l) - math.cos(d) * math.sin(l) * math.cos(p)
    az = math.degrees(math.atan2(y, x)) % 360
    return a, az



def recta_altura(lat, lon, zv, da_min):
    """Recta de altura en coordenadas planas (millas) respecto a (lat0, lon0)."""
    n = da_min
    plat = lat + n * math.cos(math.radians(zv)) / 60
    plon = lon + n * math.sin(math.radians(zv)) / (60 * math.cos(math.radians(lat)))
    return plat, plon


def p20(rows, lat0, lon0):
    lat1, lon1 = 35 + 10 / 60, -(25 + 18 / 60)
    rv, vb = 282.0, 11.0
    t1, t2 = 12 + 32 / 60 + 50 / 3600, 14 + 19 / 60 + 10 / 3600
    dist = vb * (t2 - t1)
    avanzada = (lat1 + dist * math.cos(math.radians(rv)) / 60,
                lon1 + dist * math.sin(math.radians(rv)) / (60 * math.cos(math.radians(lat1))))
    gha, dec = gha_dec(rows, t2)
    P = (gha + avanzada[1]) % 360
    P = P - 360 if P > 180 else P
    ac, zv2 = altura_azimut(avanzada[0], dec, P)
    a_ap = (72 + 1.4 / 60) + 2.0 / 60 - 1.76 * math.sqrt(6) / 60
    refrac = 1.02 / math.tan(math.radians(a_ap + 7.31 / (a_ap + 4.4))) / 60
    ao = a_ap + 15.9 / 60 - refrac
    da2 = (ao - ac) * 60

    # la recta de la mañana se traslada con el rumbo y la velocidad navegada
    m = ((avanzada[0] - lat1) * 60 * math.cos(math.radians(lat1)),
         (avanzada[1] - lon1) * 60 * math.cos(math.radians(lat1)))

    def plano(lat, lon, zv, da):
        plat, plon = recta_altura(lat, lon, zv, da)
        return ((plon - lon1) * 60 * math.cos(math.radians(lat1)), (plat - lat1) * 60)

    p1 = plano(avanzada[0], avanzada[1], 132.5, -5.8)
    p2 = plano(avanzada[0], avanzada[1], zv2, da2)
    d1 = (math.sin(math.radians(132.5 + 90)), math.cos(math.radians(132.5 + 90)))
    d2 = (math.sin(math.radians(zv2 + 90)), math.cos(math.radians(zv2 + 90)))
    den = d1[0] * d2[1] - d1[1] * d2[0]
    t = ((p2[0] - p1[0]) * d2[1] - (p2[1] - p1[1]) * d2[0]) / den
    x, y = p1[0] + t * d1[0], p1[1] + t * d1[1]
    return (lat1 + y / 60, lon1 + x / (60 * math.cos(math.radians(lat1)))), da2, zv2


def hhmmss(h):
    h %= 24
    m, s = divmod(h * 3600, 60)
    return f'{int(m)//60:02d} {int(m)%60:02d} {s:04.1f}'


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--exam', type=int, required=True)
    ap.add_argument('--cachedir', default=os.path.join(os.environ.get('TMPDIR', '/tmp'), 'almanaques'))
    args = ap.parse_args()
    kv = load_env()

    print('== P11 ortodrómica (sin almanaque) ==')
    l1, L1 = math.radians(33 + 40 / 60), math.radians(-(12 + 16 / 60))
    l2, L2 = math.radians(41 + 25 / 60), math.radians(-(53 + 7 / 60))
    cosd = math.sin(l1) * math.sin(l2) + math.cos(l1) * math.cos(l2) * math.cos(L2 - L1)
    d = math.degrees(math.acos(max(-1, min(1, cosd))))
    print(f'   d = {d*60:.1f} millas   (marcada: 1.978,9 → D)')

    print('\n== P13 altura estimada desde dec y P ==')
    a, _ = altura_azimut(33 + 22.8 / 60, 9 + 33.8 / 60, 54 + 42.7 / 60)
    g, m = int(a), (a - int(a)) * 60
    print(f'   ae = {g}° {m:.1f}´   (marcada: 34°32,9 → A)')

    print('\n== P18 ángulo en el polo, 3 abr 2025 11:23 UT, L 000°01,5´E ==')
    rows = rows_of(2025, 4, 3, args.cachedir)
    gha, dec = gha_dec(rows, 11 + 23 / 60)
    P = (gha + 0.025) % 360            # L 000°01,5'E ⇒ L_oeste = -0,025
    P = 360 - P if P > 180 else P      # ángulo en el polo (< 180)
    print(f'   GHA ☉ = {gha:.3f}°  Dec = {dec:.3f}°  → P = {P:.1f}° = '
          f'{int(P)}° {(P - int(P)) * 60:.1f}´   (marcada: 10°01,4 → A)')

    print('\n== P19 paso del Sol por el meridiano, 8 jul 2025, L 060°25´W ==')
    rows = rows_of(2025, 7, 8, args.cachedir)
    ut = paso_meridiano(rows, 60 + 25 / 60)
    hrb = ut - 4                       # huso 4 W
    print(f'   paso por el meridiano a UT = {hhmmss(ut)}  → HRB = {hhmmss(hrb)}   '
          f'(marcada: 12 06,9 → B)')

    print('\n== P16 ocaso del Sol, 10 feb 2025, l 12°49´S L 050°20´E ==')
    rows = rows_of(2025, 2, 10, args.cachedir)
    ut = orto_ocaso(rows, -(12 + 49 / 60), -(50 + 20 / 60), ocaso=True)
    hrb = ut + 3                       # huso 3 E (hora legal, no hora media)
    print(f'   ocaso a UT = {hhmmss(ut)}  → HRB = {hhmmss(hrb)}   (marcada: 18 09 38 → A)')

    print('\n== P17 Ct al orto del Sol, 9 dic 2025, l 40°N L 020°W, Za 130°, Rv 320° ==')
    rows = rows_of(2025, 12, 9, args.cachedir)
    ut = orto_ocaso(rows, 40.0, 20.0, ocaso=False)
    gha, dec = gha_dec(rows, ut)
    P = (gha - 20.0) % 360            # L 020°W ⇒ L_oeste = +20
    if P > 180:
        P -= 360                      # negativo = astro al E del meridiano (orto)
    alt, zv = altura_azimut(40.0, dec, P)
    ct = zv - 130.0
    print(f'   orto UT = {hhmmss(ut)} · Dec = {dec:.2f}° · P = {P:.2f}° · Zv = {zv:.1f}°')
    print(f'   Ct = Zv − Za = {ct:+.1f}°  → Ra = Rv − Ct = {320 - ct:.1f}°   '
          f'(marcada: Ct −9,5 Ra 329,5 → C)')


    print("\n== P20 recta de altura (dos observaciones), 19 may 2025 ==")
    rows = rows_of(2025, 5, 19, args.cachedir)
    (latf, lonf), da2, zv2 = p20(rows, 35 + 10 / 60, -(25 + 18 / 60))
    print(f"   Δa tarde = {da2:+.1f}′ · Zv = {zv2:.1f}°")
    print(f"   situación = l {int(latf)}° {(latf % 1) * 60:.1f}´N  L {abs(int(lonf))}° {(abs(lonf) % 1) * 60:.1f}´W"
          f"   (marcada: 35°20,9´N 025°43,2´W → D)")


if __name__ == '__main__':
    main()
