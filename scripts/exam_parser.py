#!/usr/bin/env python3
"""
Parser de exámenes náuticos con la respuesta correcta marcada en ROJO.

Soporta los dos formatos encontrados en los PDFs de las comunidades:

  Formato A (Valenciana nov-2025)
      A              <- letra suelta en su propio span, a la izquierda
      Agua de mar    <- texto en otro span

  Formato B (Valenciana abr-2025)
      a) 3 minutos   <- letra, paréntesis y texto en el mismo span
      a)  +  3 minutos  <- o la letra y el texto en spans distintos de la línea

La respuesta se lee del COLOR del texto (PyMuPDF): la opción roja es la
correcta. Nunca se adivina: si no hay exactamente una opción roja, la pregunta
queda con `correct_index = None` y quien importa decide.

Uso
    python scripts/exam_parser.py examen.pdf [--json out.json]
"""
import argparse
import json
import re

import fitz

LETTERS = ('A', 'B', 'C', 'D')
RED_MIN_SHARE = 0.60

# El número de pregunta puede venir "3." o desnudo "3" (a la izquierda de la línea)
Q_NUM = re.compile(r'^(\d{1,2})\.\s*(.*)$')
Q_BARE = re.compile(r'^(\d{1,2})$')
OPT_INLINE = re.compile(r'^([a-dA-D])\)\s*(.*)$')

# Cabeceras y pies de página que no forman parte del contenido
CHROME = re.compile(
    r'(?i)(convocatoria|m[oó]d\.|pay a|el examen consta|para superar|aspirantes|'
    r'duraci[oó]n m[aá]xima|navegaci[oó]n\s*-\s*carta|teor[ií]a\s*-\s*carta|'
    # rótulos de bloque que aparecen sueltos entre preguntas y se pegaban a la
    # opción anterior: "Birgy bit INGLÉS", "... CÁLCULOS DE NAVEGACIÓN"
    r'\b(ingl[eé]s|meteorolog[ií]a|c[aá]lculos? de navegaci[oó]n|teor[ií]a de navegaci[oó]n|'
    r'c[aá]lculo de navegaci[oó]n|gen[eé]rico)\b\s*$)'
    r'|^\s*\d{1,3}\s*$'
)

# Artefactos de kerning del PDF ("l as" por "las")
KERNING = [
    (re.compile(r'\bl\s+(as|os|a|o)\b'), r'l\1'),
    (re.compile(r'\be\s+l\b'), 'el'),
    (re.compile(r'\s+([,.;:])'), r'\1'),
]


def is_red(color):
    r = (color >> 16) & 0xFF
    g = (color >> 8) & 0xFF
    b = color & 0xFF
    return r > 120 and g < 120 and b < 120


def clean(t):
    t = re.sub(r'\s+', ' ', t).strip()
    for rx, rep in KERNING:
        t = rx.sub(rep, t)
    return t


def lines_of(page, tol=3.0):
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


def parse_pdf(path):
    """Devuelve [{number, stem, options[4], reds[4], correct_index}]."""
    doc = fitz.open(path)
    questions = []
    q = None
    opt = None          # {'text': [str], 'red': n, 'total': n}

    def add(text, color):
        n = len(text.strip())
        if not n:
            return
        opt['total'] += n
        if is_red(color):
            opt['red'] += n

    def close_option():
        nonlocal opt
        if q is not None and opt is not None:
            q['options'].append(clean(' '.join(opt['text'])))
            q['reds'].append(opt['red'] / opt['total'] if opt['total'] else 0.0)
        opt = None

    for page in doc:
        for row in lines_of(page):
            spans = row['spans']
            first = spans[0]
            t = first['text'].strip()

            mq = Q_NUM.match(t) or (Q_BARE.match(t) if first['bbox'][0] < 100 else None)
            if mq and first['bbox'][0] < 100:
                close_option()
                if q is not None:
                    questions.append(q)
                q = {'number': int(mq.group(1)), 'stem': [], 'options': [], 'reds': []}
                if mq.re.groups > 1 and mq.group(2).strip():
                    q['stem'].append(mq.group(2).strip())
                for s in spans[1:]:
                    q['stem'].append(s['text'].strip())
                continue

            if q is None:
                continue
            if CHROME.search(t) and not OPT_INLINE.match(t) and not Q_NUM.match(t):
                continue

            mo = OPT_INLINE.match(t)
            if mo:
                close_option()
                opt = {'text': [], 'red': 0, 'total': 0}
                if mo.group(2).strip():
                    opt['text'].append(mo.group(2).strip())
                    add(mo.group(2), first['color'])
                for s in spans[1:]:
                    opt['text'].append(s['text'].strip())
                    add(s['text'], s['color'])
                continue

            if t.upper() in LETTERS and (first['bbox'][2] - first['bbox'][0]) < 22:
                close_option()
                opt = {'text': [], 'red': 0, 'total': 0}
                for s in spans[1:]:
                    opt['text'].append(s['text'].strip())
                    add(s['text'], s['color'])
                continue

            if opt is not None:
                for s in spans:
                    opt['text'].append(s['text'].strip())
                    add(s['text'], s['color'])
            else:
                for s in spans:
                    q['stem'].append(s['text'].strip())

    close_option()
    if q is not None:
        questions.append(q)
    doc.close()

    out = []
    for q in questions:
        if len(q['options']) != 4:
            continue
        reds = [i for i, r in enumerate(q['reds']) if r >= RED_MIN_SHARE]
        out.append({
            'number': q['number'],
            'stem': clean(' '.join(q['stem'])),
            'options': q['options'],
            'reds': [round(r, 2) for r in q['reds']],
            'correct_index': reds[0] if len(reds) == 1 else None,
        })
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('pdf')
    ap.add_argument('--json')
    ap.add_argument('--quiet', action='store_true')
    args = ap.parse_args()
    qs = parse_pdf(args.pdf)
    ok = sum(1 for q in qs if q['correct_index'] is not None)
    if not args.quiet:
        for q in qs:
            a = q['correct_index']
            print(f"  {q['number']:2}. {q['stem'][:78]}")
            for i, o in enumerate(q['options']):
                print(f"       {'ABCD'[i]}) {o[:66]}{'  ←' if i == a else ''}")
    print(f"\n{len(qs)} preguntas · {ok} con respuesta clara · {len(qs) - ok} dudosas")
    if args.json:
        with open(args.json, 'w', encoding='utf-8') as f:
            json.dump(qs, f, ensure_ascii=False, indent=1)
        print(f"guardado {args.json}")


if __name__ == '__main__':
    main()
