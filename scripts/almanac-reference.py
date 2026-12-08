#!/usr/bin/env python3
"""
Extrae datos del Almanaque Náutico para las preguntas CY que lo necesitan.

Para cada pregunta CY con needs_material='almanaque':
  · Sol    → fila horaria del día en la página diaria del almanaque (exacta)
  · Aries  → horario de Aries a 0h UT, calculado (validado a 0.0')
  · Estrella → SHA y declinación de la tabla de estrellas del año + Aries 0h

Salida: JSON con {question_id: reference_data} listo para subir a Supabase.

Uso:
    python scripts/almanac-reference.py              # todas
    python scripts/almanac-reference.py --ids 26555  # solo algunas
    python scripts/almanac-reference.py --cachedir X --out Y
"""
import argparse
import io
import json
import logging
import math
import os
import re
import urllib.request
from contextlib import redirect_stderr
from datetime import date

logging.disable(logging.CRITICAL)

SUPABASE_URL = os.environ.get('VITE_SUPABASE_URL', 'https://lizdcgchdwoejgvsywnn.supabase.co').rstrip('/')
SUPABASE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
BUCKET = 'nautica-documentacion'
ALMANAC_PATH = 'almanaque-perseis/almanaque-perseis-{year}.pdf'

MESES = {'enero': 1, 'febrero': 2, 'marzo': 3, 'abril': 4, 'mayo': 5, 'junio': 6,
         'julio': 7, 'agosto': 8, 'septiembre': 9, 'setiembre': 9, 'octubre': 10,
         'noviembre': 11, 'diciembre': 12, 'xaneiro': 1, 'xuño': 6, 'xullo': 7}


# ── Astronomía ───────────────────────────────────────────────────────────────

def julian_day(y, mo, d, h=0, mi=0, s=0):
    if mo <= 2:
        y -= 1
        mo += 12
    a = y // 100
    b = 2 - a + a // 4
    return (int(365.25 * (y + 4716)) + int(30.6001 * (mo + 1)) + d + b - 1524.5
            + (h + mi / 60 + s / 3600) / 24)


def gha_aries(y, mo, d, h=0, mi=0, s=0):
    """Horario de Aries en Greenwich (tiempo sidéreo aparente). Validado a 0.0'."""
    dd = julian_day(y, mo, d, h, mi, s) - 2451545.0
    t = dd / 36525.0
    gmst = (280.46061837 + 360.98564736629 * dd + 0.000387933 * t * t
            - t * t * t / 38710000.0)
    lp = (280.4665 + 36000.7698 * t) % 360
    lpp = (218.3165 + 481267.8813 * t) % 360
    om = math.radians((125.04452 - 1934.136261 * t) % 360)
    dpsi = (-17.20 * math.sin(om) - 1.32 * math.sin(math.radians(2 * lp))
            - 0.23 * math.sin(math.radians(2 * lpp)) + 0.21 * math.sin(2 * om))
    eps = 23.4392911 - 0.0130042 * t
    return (gmst + dpsi * math.cos(math.radians(eps)) / 3600.0) % 360.0


# ── Almanaques en PDF ────────────────────────────────────────────────────────

def almanac_pdf(year, cachedir):
    import pypdf
    fn = os.path.join(cachedir, f'almanaque-{year}.pdf')
    if not os.path.exists(fn):
        url = f'{SUPABASE_URL}/storage/v1/object/authenticated/{BUCKET}/{ALMANAC_PATH.format(year=year)}'
        req = urllib.request.Request(url, headers={'apikey': SUPABASE_KEY,
                                                   'Authorization': 'Bearer ' + SUPABASE_KEY})
        with urllib.request.urlopen(req, timeout=180) as r, open(fn, 'wb') as f:
            f.write(r.read())
    return pypdf.PdfReader(fn)


FIRST_DAY_PAGE = {}   # year -> índice 0-based de la página del 1 de enero


def find_first_day_page(reader, year):
    """Localiza la página del 1 de enero (una página por día desde ahí)."""
    buf = io.StringIO()
    with redirect_stderr(buf):
        for i, page in enumerate(reader.pages[:60]):
            try:
                t = page.extract_text() or ''
            except Exception:
                continue
            if re.search(r'1\s+de\s+enero\s+de\s+' + str(year), t, re.I):
                return i
    return None


ROW = re.compile(r'^(\d{1,2})\s+(\d{1,3})\s+([\d.]+)\s+(.*)$')


def sun_day_rows(reader, year, month, day):
    """Filas horarias (h, hG Sol, Dec) de la página diaria del almanaque.

    El formato de la tabla es:
        0 180 33.2 + 22 02.8 93 17.7 + 10 29.3 ...
        h hG_g hG_m [signo] dec_g dec_m ...
    Los grados y el signo de la declinación solo se imprimen cada pocas filas;
    en el resto la fila trae únicamente los minutos, así que se heredan.
    Tras la fila h=24 empieza otro bloque (planetas) que se descarta.
    """
    first = FIRST_DAY_PAGE.get(year)
    if first is None:
        first = find_first_day_page(reader, year)
        FIRST_DAY_PAGE[year] = first
    if first is None:
        return None
    doy = date(year, month, day).timetuple().tm_yday
    idx = first + doy - 1
    if idx >= len(reader.pages):
        return None
    buf = io.StringIO()
    with redirect_stderr(buf):
        text = reader.pages[idx].extract_text() or ''

    rows = []
    dec_deg, dec_sign = None, 1
    for line in text.split('\n'):
        m = ROW.match(line.strip())
        if not m:
            continue
        h = int(m.group(1))
        if h > 24:
            continue
        if rows and h == 0:          # segundo bloque: planetas
            break
        gha = float(m.group(2)) + float(m.group(3)) / 60
        rest = m.group(4).split()
        dec = None
        if rest and rest[0] in ('+', '–', '-', '−'):
            sign = -1 if rest[0] != '+' else 1
            try:
                dec_deg, dec_sign = float(rest[1]), sign
                dec = dec_sign * (dec_deg + float(rest[2]) / 60)
            except (IndexError, ValueError):
                pass
        else:
            try:
                if dec_deg is not None:
                    dec = dec_sign * (dec_deg + float(rest[0]) / 60)
            except (IndexError, ValueError):
                pass
        if dec is None and rows:
            dec = rows[-1]['dec']
        if dec is None:
            continue
        rows.append({'h': h, 'gha': round(gha, 4), 'dec': round(dec, 4)})
    return rows or None


# ── Tabla de estrellas ───────────────────────────────────────────────────────

STAR_NEEDED = {
    10: 'Almak', 11: 'Polaris', 15: 'Algol', 19: 'Aldebaran', 20: 'Rigel',
    24: 'Mintaka', 26: 'Alnitak', 31: 'Canopus', 54: 'Dubhe', 55: 'Denebola',
    93: 'Enif', 2: 'Caph', 5: 'Schedar', 9: 'Achernar', 25: 'Betelgeuse',
    30: 'Sirius', 33: 'Procyon', 34: 'Pollux', 44: 'Spica', 50: 'Antares',
    53: 'Vega', 56: 'Deneb', 58: 'Alphard', 62: 'Alphard', 74: 'Fomalhaut',
}


def star_table(reader, year):
    """SHA y declinación mensuales por número de estrella."""
    buf = io.StringIO()
    stars = {}
    mode = None
    with redirect_stderr(buf):
        for i, page in enumerate(reader.pages):
            try:
                t = page.extract_text() or ''
            except Exception:
                continue
            if 'DECLINACIÓN' in t.upper():
                mode = 'dec'
            elif 'A.S.' in t:
                mode = 'sha'
            else:
                continue
            for line in t.split('\n'):
                m = re.match(r'^(\d{1,2})\s+-\s+(.*)$', line.strip())
                if not m:
                    continue
                num = int(m.group(1))
                rest = m.group(2).split()
                if len(rest) < 16:
                    continue
                try:
                    months = [float(x) for x in rest[-12]]
                    deg = float(rest[-13])
                except ValueError:
                    continue
                stars.setdefault(num, {})['name'] = rest[-15]
                stars[num][mode] = {'deg': deg, 'months': months}
    return stars


# ── Parseo del enunciado ─────────────────────────────────────────────────────

def parse_datetime(text, exam_year):
    """(año, mes, día, h, m, s) del enunciado; None si no hay fecha completa."""
    tl = text.lower()
    y = mo = d = None
    m = re.search(r'(\d{1,2})[/\-](\d{1,2})[/\-](\d{4})', tl)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
    else:
        m = re.search(r'(\d{1,2})\s*(?:de\s+)?([a-záéíóúñ]+)\s+(?:de\s+|del\s+)(\d{4})', tl)
        if m and m.group(2) in MESES:
            d, mo, y = int(m.group(1)), MESES[m.group(2)], int(m.group(3))
    if y is None and 'presente año' in tl and exam_year:
        m = re.search(r'(\d{1,2})\s*(?:de\s+)?([a-záéíóúñ]+)', tl)
        if m and m.group(2) in MESES:
            d, mo, y = int(m.group(1)), MESES[m.group(2)], exam_year
    if y is None:
        return None

    h = mi = s = 0
    m = re.search(r'(\d{1,2})\s*h\s*(\d{1,2})\s*m\s*(\d{1,2})\s*s', tl)
    if m:
        h, mi, s = int(m.group(1)), int(m.group(2)), int(m.group(3))
    elif (m := re.search(r'(\d{1,2})[:.](\d{2})[:.](\d{2})', tl)):
        h, mi, s = int(m.group(1)), int(m.group(2)), int(m.group(3))
    elif (m := re.search(r'(\d{1,2}):(\d{2})', tl)):
        h, mi = int(m.group(1)), int(m.group(2))
    elif (m := re.search(r'=\s*(\d{2})(\d{2})\b', tl)):
        h, mi = int(m.group(1)), int(m.group(2))
    return y, mo, d, h, mi, s


def detect_body(text):
    tl = text.lower()
    if re.search(r'\baries\b', tl):
        return 'aries'
    if re.search(r'\b(sol|ʘ|⊙)\b', tl):
        return 'sun'
    m = re.search(r'estrella\s+(\d{1,2})', tl)
    if m:
        return f'star:{int(m.group(1))}'
    for num, name in STAR_NEEDED.items():
        if name.lower() in tl:
            return f'star:{num}'
    return None


# ── Main ─────────────────────────────────────────────────────────────────────

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--ids', nargs='*', type=int)
    ap.add_argument('--cachedir', default=os.path.join(os.environ.get('TMPDIR', '/tmp'), 'almanaques'))
    ap.add_argument('--out', default='almanac-reference.json')
    args = ap.parse_args()
    os.makedirs(args.cachedir, exist_ok=True)

    def api(path):
        req = urllib.request.Request(SUPABASE_URL + path,
                                     headers={'apikey': SUPABASE_KEY,
                                              'Authorization': 'Bearer ' + SUPABASE_KEY})
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read())

    qs = api("/rest/v1/questions?select=id,exam_id,question_text"
             "&license_type=eq.CY&needs_material=eq.almanaque&order=id")
    if args.ids:
        qs = [q for q in qs if q['id'] in args.ids]

    exam_ids = sorted({q['exam_id'] for q in qs})
    exams = api(f"/rest/v1/exams?select=id,year&id=in.({','.join(map(str, exam_ids))})")
    year_of = {e['id']: e['year'] for e in exams}

    readers, star_tables = {}, {}
    results = {}
    for q in qs:
        text = q['question_text'] or ''
        body = detect_body(text)
        dt = parse_datetime(text, year_of.get(q['exam_id']))
        if not body or not dt:
            print(f"  skip {q['id']}: body={body} dt={dt}")
            continue
        y, mo, d, h, mi, s = dt
        try:
            if y not in readers:
                readers[y] = almanac_pdf(y, args.cachedir)
            reader = readers[y]
        except Exception as exc:
            print(f"  skip {q['id']}: sin almanaque {y} ({exc})")
            continue

        ref = {'type': 'almanac', 'year': y, 'date': f'{y:04d}-{mo:02d}-{d:02d}',
               'body': body, 'source': 'Almanaque Náutico Perseis'}

        if body == 'aries':
            ref['gha_aries_0h'] = round(gha_aries(y, mo, d, 0, 0, 0), 3)
        elif body == 'sun':
            rows = sun_day_rows(reader, y, mo, d)
            if not rows:
                print(f"  skip {q['id']}: sin filas del Sol para {y}-{mo:02d}-{d:02d}")
                continue
            ref['hourly'] = rows
        else:
            num = int(body.split(':')[1])
            if y not in star_tables:
                star_tables[y] = star_table(reader, y)
            st = star_tables[y].get(num)
            if not st or 'sha' not in st or 'dec' not in st:
                print(f"  skip {q['id']}: estrella {num} no encontrada en {y}")
                continue
            month_idx = mo - 1
            sha = st['sha']['deg'] + st['sha']['months'][month_idx] / 60
            dec = st['dec']['deg'] + st['dec']['months'][month_idx] / 60
            ref.update({'star': st.get('name'), 'star_number': num,
                        'sha': round(sha, 3), 'dec': round(dec, 3),
                        'gha_aries_0h': round(gha_aries(y, mo, d, 0, 0, 0), 3)})

        results[str(q['id'])] = ref
        print(f"  ok  {q['id']} {body:10} {ref['date']} {h:02d}:{mi:02d}:{s:02d}")

    with open(args.out, 'w', encoding='utf-8') as f:
        json.dump(results, f, ensure_ascii=False, indent=1)
    print(f"\n{len(results)}/{len(qs)} resueltas → {args.out}")


if __name__ == '__main__':
    main()
