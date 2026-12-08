#!/usr/bin/env python3
"""
Extractor determinista de exámenes cuya hoja marca la respuesta en ROJO.

Por qué existe: `scripts/import-exam.js` le pide al LLM que *adivine* el
`correct_index` mirando solo el texto, así que puede inventarse la respuesta.
Las hojas "resueltas" marcan la opción correcta en rojo; esto lo lee del
propio PDF (PyMuPDF expone el color de cada span), sin OCR ni LLM.

Método
  1. `page.get_text('dict')` → spans con su color y su caja.
  2. En estos exámenes cada opción ocupa su propia línea: una letra suelta
     (A/B/C/D) a la izquierda y el texto de la opción a la derecha.
  3. Se mide qué proporción del texto de la opción va en rojo.
  4. Se agrupan las opciones de 4 en 4 (A,B,C,D). La opción roja es la
     correcta; si no hay exactamente una, la pregunta queda como dudosa en
     vez de inventar la respuesta.

Uso
    python scripts/extract-exam-red.py --file examen.pdf
    python scripts/extract-exam-red.py --file examen.pdf --json respuestas.json
    python scripts/extract-exam-red.py --file examen.pdf --dump-text texto.txt
"""
import argparse
import json

import fitz  # PyMuPDF

LETTERS = ('A', 'B', 'C', 'D')
RED_MIN_SHARE = 0.60      # proporción del texto de la opción que debe ir en rojo


def is_red(color):
    """Color de span de PyMuPDF: entero 0xRRGGBB."""
    r = (color >> 16) & 0xFF
    g = (color >> 8) & 0xFF
    b = color & 0xFF
    return r > 120 and g < 120 and b < 120


def lines_of(page, tol=3.0):
    """Agrupa los spans de la página en líneas, ordenadas de arriba abajo."""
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


def option_of(row):
    """(letra, proporción_de_rojo) si la línea es una opción; si no, None."""
    letter = None
    letter_x1 = None
    for s in row['spans']:
        t = s['text'].strip()
        if t.upper() in LETTERS and (s['bbox'][2] - s['bbox'][0]) < 22:
            letter = t.upper()
            letter_x1 = s['bbox'][2]
            break
    if letter is None:
        return None
    red = tot = 0
    for s in row['spans']:
        if letter_x1 is not None and s['bbox'][0] < letter_x1 - 1:
            continue
        n = len(s['text'].strip())
        if not n:
            continue
        tot += n
        if is_red(s['color']):
            red += n
    return letter, (red / tot if tot else 0.0)


def questions_of(pdf, pages=None):
    """Lista de preguntas; cada una es la lista de sus 4 opciones + 'answer'."""
    doc = fitz.open(pdf)
    todo = range(1, len(doc) + 1) if pages is None else pages
    out = []
    current = []
    for p in todo:
        for row in lines_of(doc[p - 1]):
            opt = option_of(row)
            if not opt:
                continue
            letter, share = opt
            if letter == 'A' and current:
                out.append(current)
                current = []
            current.append({'letter': letter, 'red': round(share, 2), 'page': p})
            if letter == 'D':
                out.append(current)
                current = []
    if current:
        out.append(current)
    doc.close()

    for q in out:
        reds = [o for o in q if o['red'] >= RED_MIN_SHARE]
        q[0]['answer'] = 'ABCD'.index(reds[0]['letter']) if len(reds) == 1 and len(q) == 4 else None
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--file', required=True)
    ap.add_argument('--pages', nargs='*', type=int)
    ap.add_argument('--json')
    ap.add_argument('--dump-text')
    args = ap.parse_args()

    qs = questions_of(args.file, args.pages)
    ok = sum(1 for q in qs if q[0].get('answer') is not None)
    for i, q in enumerate(qs, 1):
        a = q[0].get('answer')
        detalle = ' '.join(f"{o['letter']}={o['red']:.2f}" for o in q)
        print(f"  P{i:2}: {detalle}  → {'ABCD'[a] if a is not None else '??'}")
    print(f"\n{len(qs)} preguntas · {ok} con respuesta clara · {len(qs) - ok} dudosas")

    if args.json:
        with open(args.json, 'w', encoding='utf-8') as f:
            json.dump([{'index': i + 1, 'answer': q[0].get('answer'),
                        'options': [{'letter': o['letter'], 'red': o['red']} for o in q]}
                       for i, q in enumerate(qs)], f, indent=1)
        print(f"guardado {args.json}")
    if args.dump_text:
        doc = fitz.open(args.file)
        with open(args.dump_text, 'w', encoding='utf-8') as f:
            f.write('\n\f\n'.join(p.get_text('text') for p in doc))
        doc.close()
        print(f"texto guardado {args.dump_text}")


if __name__ == '__main__':
    main()
