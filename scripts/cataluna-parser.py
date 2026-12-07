"""
Importador de exámenes de Cataluña.
- Preguntas: del PDF del examen (texto)
- Respuestas: de las marcas ROJAS de la hoja de respuestas
"""

import re
import json
import subprocess
import os
import sys
import cv2
import numpy as np

POPPLER = r'C:\poppler\Library\bin'
ESC = 300 / 72.0


# ── Utilidades PDF ────────────────────────────────────────────────────────
def pdf_to_text(pdf_path, out_txt):
    subprocess.run([f'{POPPLER}\\pdftotext.exe', '-layout', pdf_path, out_txt],
                   capture_output=True, timeout=120)
    if os.path.exists(out_txt):
        return open(out_txt, encoding='utf-8', errors='ignore').read()
    return ''


def pdf_to_bbox(pdf_path, out_html):
    subprocess.run([f'{POPPLER}\\pdftotext.exe', '-bbox', pdf_path, out_html],
                   capture_output=True, timeout=120)
    return open(out_html, encoding='utf-8', errors='ignore').read() if os.path.exists(out_html) else ''


def pdf_to_image(pdf_path, base):
    subprocess.run([f'{POPPLER}\\pdftoppm.exe', '-jpeg', '-r', '300', '-f', '1', '-l', '1',
                    pdf_path, base], capture_output=True, timeout=180)
    p = base + '-1.jpg'
    return p if os.path.exists(p) else None


# ── 1. Extraer RESPUESTAS de las marcas rojas ────────────────────────────
def extract_answers(pdf_path, work_dir, n_questions=45):
    bbox_html = pdf_to_bbox(pdf_path, os.path.join(work_dir, 'ans_bbox.txt'))
    img_path = pdf_to_image(pdf_path, os.path.join(work_dir, 'ans_img'))
    if not img_path:
        return {}

    img = cv2.imread(img_path)
    b, g, r = cv2.split(img.astype(int))
    mask = ((r > 140) & (g < 110) & (b < 110)).astype(np.uint8)

    words = []
    for x1, y1, x2, y2, txt in re.findall(
        r'<word xMin="([\d.]+)" yMin="([\d.]+)" xMax="([\d.]+)" yMax="([\d.]+)">([^<]*)</word>',
        bbox_html):
        words.append({'t': txt.strip(), 'cx': (float(x1)+float(x2))/2, 'cy': (float(y1)+float(y2))/2})

    numeros = [w for w in words if re.fullmatch(r'\d{1,2}', w['t']) and 1 <= int(w['t']) <= n_questions]
    letras = [w for w in words if w['t'] in ('a', 'b', 'c', 'd')]

    def red_at(cx, cy, rad=13):
        px, py = int(cx * ESC), int(cy * ESC)
        y1_, y2_ = max(0, py-rad), min(mask.shape[0], py+rad)
        x1_, x2_ = max(0, px-rad), min(mask.shape[1], px+rad)
        return int(mask[y1_:y2_, x1_:x2_].sum())

    answers = {}
    for num in numeros:
        n = int(num['t'])
        if n in answers:
            continue
        cand = [c for c in letras if abs(c['cy']-num['cy']) < 4.5 and c['cx'] > num['cx']-2]
        cand.sort(key=lambda c: c['cx'])
        if len(cand) < 4:
            continue
        cuatro = cand[:4]
        if [c['t'] for c in cuatro] != ['a', 'b', 'c', 'd']:
            continue
        rojos = [red_at(c['cx'], c['cy']) for c in cuatro]
        mx = max(rojos)
        if mx > 30 and sorted(rojos)[-2] < mx * 0.35:   # una marca clara
            answers[n] = 'abcd'[rojos.index(mx)]

    return answers


# ── 2. Extraer PREGUNTAS del examen ──────────────────────────────────────
# Líneas de marca de agua y pie de página que hay que eliminar.
# OJO: los PDF de Cataluña usan glifos de fuentes de símbolos (U+F0B7 y
# similares) como viñeta. Hay que limpiarlos antes de comparar, si no la
# cabecera "UT2 ..." no se detecta y se cuela como si fuera una opción.
PRIVATE_USE = re.compile(r'[\ue000-\uf8ff]')

WATERMARK = re.compile(r'^[A-ZÁÉÍÓÚÑ\'’\s\.,:]{1,22}$')
FOOTER_PATTERNS = [
    r'Carrer del Mediterrani.*',
    r'43860 L.Ametlla de Mar.*',
    r'Tel\.?:.*',
    r'Fax:.*',
    r'http://nautica\.gencat\.cat.*',
    r'Espai reservat pels càlculs.*',
    r'Generalitat de Catalunya.*',
    r'Departament d.*',
    r'Alimentació i Agenda Rural.*',
    r'Ramaderia, Pesca i Alimentació.*',
    r'Direcció General de Política Marítima.*',
    r'i Pesca Sostenible.*',
    r'Escola de Capacitació Nauticopesquera.*',
    r'Clau / Clave:.*',
    r'Examen teòric de.*',
    r'Examen teórico de.*',
    r'Data convocat.ria.*',
    r'Lloc/Lugar:.*',
    r'Nom i cognoms:.*',
    r'Nombre y apellidos:.*',
    r'NIF/.*',
    r'^\W*UT\d*\b.*',                  # cabecera de unidad: "UT1 Nomenclatura..."
    r'^\W*\(\d+-\d+\)\W*$',            # rango "(1-4)"
    r'^\W*\d+\s*/\s*\d+\W*$',          # numeración de página
]
FOOTER_RE = re.compile('|'.join(FOOTER_PATTERNS), re.IGNORECASE)

def limpiar_simbolos(s):
    """Quita glifos de fuentes de símbolos (viñetas, adornos)."""
    return PRIVATE_USE.sub('', s)

def clean_text(s):
    """Limpia marcas de agua, pies de página y bilingüismo."""
    s = limpiar_simbolos(s)
    s = re.sub(r'\s+', ' ', s).strip()

    # Cortar en cuanto aparezca un pie de página o cabecera de unidad
    m = FOOTER_RE.search(s)
    if m:
        s = s[:m.start()].strip()

    # Quitar fragmentos de marca de agua sueltos al final (mayúsculas cortas)
    s = re.sub(r'\s+[A-ZÁÉÍÓÚÑ\'’\s\.,:]{1,22}$', '', s).strip()

    # Bilingüe: "català / castellano" → quedarse con el castellano (último
    # segmento), pero solo si el resultado tiene contenido real.
    if ' / ' in s:
        partes_ = [x.strip() for x in re.split(r'\s*/\s*', s) if x.strip()]
        if len(partes_) >= 2 and len(partes_[-1]) > 2:
            s = partes_[-1]

    # Bilingüe en LÍNEAS separadas: catalán primero, castellano empieza por "¿"
    if '¿' in s:
        i = s.index('¿')
        if i > 0:
            s = s[i:]

    return s.strip()

def extract_questions(pdf_path, work_dir, n_questions=45):
    text = pdf_to_text(pdf_path, os.path.join(work_dir, 'exam.txt'))
    if not text:
        return []

    # Quitar líneas de marca de agua y pies
    lineas = []
    for ln in text.split('\n'):
        s = limpiar_simbolos(ln).strip()
        if not s:
            continue
        if WATERMARK.match(s) and len(s) <= 18:
            continue
        if FOOTER_RE.match(s):
            continue
        lineas.append(s)

    joined = '\n'.join(lineas)

    # Separar por número de pregunta.
    # Formatos soportados: "1.- texto"  (2026)  y  "1. texto"  (2025 y anteriores)
    partes = re.split(r'(?:^|\n)\s*(\d{1,2})\.(?:-|\s)', joined)

    preguntas = []
    for i in range(1, len(partes) - 1, 2):
        n = int(partes[i])
        bloque = partes[i + 1]
        if n < 1 or n > n_questions:
            continue

        m = re.search(r'\n\s*a\)', bloque)
        if not m:
            continue
        texto_q = bloque[:m.start()].strip()
        resto = bloque[m.start():]

        opciones = []
        for letra in 'abcd':
            pat = rf'{letra}\)\s*([\s\S]*?)(?=\n\s*[abcd]\)|$)'
            mm = re.search(pat, resto)
            opciones.append(mm.group(1).strip() if mm else '')

        if len(opciones) != 4 or not all(opciones):
            continue

        preguntas.append({
            'question_order': n,
            'question_text': clean_text(texto_q),
            'options': [clean_text(o) for o in opciones],
        })

    preguntas.sort(key=lambda q: q['question_order'])
    return preguntas


if __name__ == '__main__':
    work = 'scripts/tmp_vis/work'
    os.makedirs(work, exist_ok=True)

    exam_pdf = 'scripts/tmp_vis/cat_exam.pdf'
    ans_pdf = 'scripts/tmp_vis/cat_964.pdf'

    print('=== RESPUESTAS (marcas rojas) ===')
    answers = extract_answers(ans_pdf, work, 45)
    print(f'Detectadas: {len(answers)}')
    print(' '.join(f'{k}{v}' for k, v in sorted(answers.items())))

    print('\n=== PREGUNTAS ===')
    questions = extract_questions(exam_pdf, work, 45)
    print(f'Detectadas: {len(questions)}')
    for q in questions[:3]:
        print(f"\nP{q['question_order']}: {q['question_text'][:110]}")
        for i, o in enumerate(q['options']):
            print(f"   {'abcd'[i]}) {o[:90]}")

    faltan = [n for n in range(1, 46) if n not in {q['question_order'] for q in questions}]
    print(f'\nPreguntas que faltan: {faltan}')

    json.dump({'questions': questions, 'answers': answers},
              open('scripts/tmp_vis/parsed.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    print('\nGuardado parsed.json')



