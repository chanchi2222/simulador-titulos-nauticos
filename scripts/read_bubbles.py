"""
scripts/read_bubbles.py
Convierte PDF de soluciones a JPG (via pdftoppm) y detecta
automáticamente las burbujas marcadas.

Uso:
  python scripts/read_bubbles.py soluciones.pdf [--questions 45]
  python scripts/read_bubbles.py soluciones.jpg [--questions 45]
"""

import sys
import os
import json
import subprocess
import tempfile
import numpy as np
from PIL import Image, ImageEnhance

PDFTOPPM = r"C:\poppler\Library\bin\pdftoppm.exe"

# ── Conversión PDF → JPG ──────────────────────────────────────────────────────

def pdf_to_jpg(pdf_path, dpi=200):
    """Convierte la primera página del PDF a JPG usando pdftoppm."""
    tmp = tempfile.mkdtemp()
    out_prefix = os.path.join(tmp, "sol")
    cmd = [PDFTOPPM, "-jpeg", "-r", str(dpi), "-f", "1", "-l", "1", pdf_path, out_prefix]
    result = subprocess.run(cmd, capture_output=True, text=True)
    if result.returncode != 0:
        raise RuntimeError(f"pdftoppm falló: {result.stderr}")
    # pdftoppm genera sol-1.jpg
    out_file = out_prefix + "-1.jpg"
    if not os.path.exists(out_file):
        raise RuntimeError(f"No se generó el archivo: {out_file}")
    return out_file

# ── Detección de burbujas ─────────────────────────────────────────────────────

def load_image(path):
    img = Image.open(path).convert('L')
    enhancer = ImageEnhance.Contrast(img)
    return enhancer.enhance(2.5)

def detect_answers(img, num_questions=45):
    """
    Detecta qué burbuja está marcada en cada pregunta.
    La hoja tiene dos bloques de 25 preguntas (1-25 izquierda, 26-50 derecha).
    """
    arr  = np.array(img)
    h, w = arr.shape
    letters = ['a', 'b', 'c', 'd']
    answers = {}

    # Coordenadas calibradas para el formato de Andalucía (200dpi)
    # Bloque izquierdo:  P1-25
    # Bloque derecho:    P26-50
    blocks = [
        {'q_start': 1,  'q_count': min(25, num_questions),
         'x0': 0.08, 'x1': 0.52, 'y0': 0.595, 'y1': 0.975},
        {'q_start': 26, 'q_count': max(0, min(25, num_questions - 25)),
         'x0': 0.535, 'x1': 0.965, 'y0': 0.595, 'y1': 0.975},
    ]

    for block in blocks:
        if block['q_count'] <= 0:
            break

        bx0 = int(w * block['x0'])
        bx1 = int(w * block['x1'])
        by0 = int(h * block['y0'])
        by1 = int(h * block['y1'])
        zone = arr[by0:by1, bx0:bx1]
        zh, zw = zone.shape

        # Margen izquierdo para saltar los números de pregunta (~18% del ancho)
        margin = int(zw * 0.18)
        bzone  = zone[:, margin:]
        bw     = bzone.shape[1]
        quarter = bw // 4

        franja_h = zh / 25

        for i in range(block['q_count']):
            q_num = block['q_start'] + i
            fy0 = int(i * franja_h)
            fy1 = int((i + 1) * franja_h)
            row = bzone[fy0:fy1, :]

            # Calcular oscuridad de cada cuarto (a, b, c, d)
            darkness = []
            for j in range(4):
                cell = row[:, j*quarter:(j+1)*quarter]
                # Píxeles muy oscuros (< 90) = burbuja rellena
                dark_pct = np.sum(cell < 90) / cell.size * 100
                darkness.append(dark_pct)

            best_idx  = darkness.index(max(darkness))
            threshold = 1.5  # mínimo % para considerar marcada

            answers[q_num] = letters[best_idx] if max(darkness) >= threshold else None

    return answers

# ── Main ──────────────────────────────────────────────────────────────────────

def process(input_path, num_questions=45):
    ext = os.path.splitext(input_path)[1].lower()

    if ext == '.pdf':
        print(f"Convirtiendo PDF a JPG...")
        jpg_path = pdf_to_jpg(input_path)
        print(f"Convertido: {jpg_path}")
    else:
        jpg_path = input_path

    img = load_image(jpg_path)
    answers = detect_answers(img, num_questions)
    return answers

def main():
    if len(sys.argv) < 2:
        print("Uso: python read_bubbles.py <soluciones.pdf|jpg> [--questions N]")
        sys.exit(1)

    input_path   = sys.argv[1]
    num_questions = 45
    if '--questions' in sys.argv:
        num_questions = int(sys.argv[sys.argv.index('--questions') + 1])

    answers = process(input_path, num_questions)

    detected = sum(1 for v in answers.values() if v)
    print(f"\nRespuestas detectadas: {detected}/{num_questions}\n")

    for i in range(1, num_questions + 1):
        letter = answers.get(i)
        mark   = '✓' if letter else '?'
        print(f"  {mark} {str(i).rjust(2)}: {letter or 'NO DETECTADA'}")

    # Guardar JSON
    out_path = os.path.splitext(input_path)[0] + '_answers.json'
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump({'answers': {str(k): v for k, v in answers.items()},
                   'total': num_questions}, f, ensure_ascii=False, indent=2)
    print(f"\nGuardado: {out_path}")
    return answers

if __name__ == '__main__':
    main()
