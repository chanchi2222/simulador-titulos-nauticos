import sys
import json
import numpy as np
import cv2


def find_peaks_1d(arr, min_dist=20, min_height_ratio=0.2):
    """Encuentra picos en un array 1D sin scipy."""
    threshold = arr.max() * min_height_ratio
    peaks = []
    for i in range(1, len(arr) - 1):
        if arr[i] > arr[i-1] and arr[i] >= arr[i+1] and arr[i] > threshold:
            # Verificar distancia mínima
            if not peaks or (i - peaks[-1]) >= min_dist:
                peaks.append(i)
    return peaks


def cluster_positions(positions, tolerance=15):
    """Agrupa posiciones cercanas en clusters."""
    if not positions:
        return []
    sorted_pos = sorted(positions)
    clusters = []
    current = [sorted_pos[0]]
    for p in sorted_pos[1:]:
        if p - current[-1] <= tolerance:
            current.append(p)
        else:
            clusters.append(int(np.mean(current)))
            current = [p]
    clusters.append(int(np.mean(current)))
    return clusters


def read_sheet(image_path, n_questions=45):
    img = cv2.imread(image_path)
    if img is None:
        raise RuntimeError(f"No se pudo cargar: {image_path}")

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    h, w = gray.shape
    print(f"Imagen: {w}x{h}", file=sys.stderr)

    # ── Localizar la zona de la cuadrícula de respuestas ─────────────────────
    # La cuadrícula está en la mitad inferior de la hoja
    # En hojas A4 verticales con cabecera: aprox 35%-95% de altura

    # 1. Buscar la zona con más densidad de píxeles oscuros regulares
    # Proyección horizontal para encontrar dónde empieza la tabla
    row_dark = np.sum(gray < 128, axis=1)

    # La tabla tiene filas muy regulares. Buscar zona con densidad constante
    # Empezar desde el 30% de la altura
    y_start_search = int(h * 0.25)

    # ── Detectar columnas de burbujas ────────────────────────────────────────
    # Analizar zona de respuestas (desde 35% hasta 95%)
    y_zone_start = int(h * 0.35)
    y_zone_end   = int(h * 0.97)
    zone = gray[y_zone_start:y_zone_end, :]
    zh, zw = zone.shape
    print(f"Zona respuestas: {zw}x{zh} (y={y_zone_start}-{y_zone_end})", file=sys.stderr)

    # Proyección vertical: columnas con muchos píxeles oscuros = columnas de burbujas
    col_dark = np.sum(zone < 128, axis=0)

    # Suavizar
    kernel = np.ones(15) / 15
    col_smooth = np.convolve(col_dark, kernel, mode='same')

    # Encontrar picos de columnas
    all_peaks = find_peaks_1d(col_smooth, min_dist=40, min_height_ratio=0.15)
    print(f"Picos verticales brutos: {len(all_peaks)}", file=sys.stderr)

    # Agrupar picos cercanos
    columns = cluster_positions(all_peaks, tolerance=25)
    print(f"Columnas agrupadas: {len(columns)} → {columns[:15]}", file=sys.stderr)

    # Esperamos ~8 columnas (4 por bloque x 2 bloques)
    # Si hay más, filtrar por intensidad
    if len(columns) > 10:
        # Quedarnos con los más intensos
        with_intensity = [(c, col_smooth[c]) for c in columns]
        with_intensity.sort(key=lambda x: -x[1])
        columns = sorted([c for c, _ in with_intensity[:8]])
        print(f"Columnas filtradas a 8: {columns}", file=sys.stderr)

    if len(columns) < 4:
        raise RuntimeError(f"Muy pocas columnas detectadas: {len(columns)}")

    return columns, zone, y_zone_start


def measure_grid(gray, columns, y_start, y_end, n_questions=45):
    """Mide la oscuridad en la cuadrícula y devuelve respuestas."""
    h, w = gray.shape

    # Separar columnas en bloque izquierdo (P1-25) y derecho (P26-45)
    x_mid = w // 2
    left_cols  = [c for c in columns if c < x_mid]
    right_cols = [c for c in columns if c >= x_mid]

    print(f"Columnas izq: {left_cols}", file=sys.stderr)
    print(f"Columnas der: {right_cols}", file=sys.stderr)

    answers = {}

    def process_block(cols, start_q, end_q, label):
        if len(cols) < 4:
            print(f"  {label}: solo {len(cols)} columnas, saltando", file=sys.stderr)
            return

        cols = sorted(cols)[:4]
        n_questions_block = end_q - start_q + 1

        # Altura de cada fila
        zone_h = y_end - y_start
        row_h = zone_h / n_questions_block

        print(f"  {label}: {len(cols)} columnas, {n_questions_block} filas, altura fila={row_h:.1f}px", file=sys.stderr)

        for i in range(n_questions_block):
            q_num = start_q + i
            if q_num > end_q:
                break

            cy = int(y_start + (i + 0.5) * row_h)

            darkness = []
            for cx in cols:
                # Medir región circular
                r = int(row_h * 0.35)
                y1, y2 = max(0, cy - r), min(h, cy + r)
                x1, x2 = max(0, cx - r), min(w, cx + r)
                region = gray[y1:y2, x1:x2]

                if region.size == 0:
                    darkness.append(0)
                else:
                    d = float(np.sum(region < 100) / region.size)
                    darkness.append(d)

            if max(darkness) > 0.15:
                letters = ['a', 'b', 'c', 'd']
                best = int(np.argmax(darkness))
                answers[q_num] = letters[best]

        return

    # Procesar bloques
    process_block(left_cols, 1, min(25, n_questions), "Bloque izquierdo")
    if n_questions > 25:
        process_block(right_cols, 26, min(n_questions, 50), "Bloque derecho")

    return answers


def main():
    if len(sys.argv) < 2:
        print("Uso: python read_answer_sheet.py <imagen.jpg> [--questions N]", file=sys.stderr)
        sys.exit(1)

    image_path = sys.argv[1]
    n_questions = 45
    if '--questions' in sys.argv:
        n_questions = int(sys.argv[sys.argv.index('--questions') + 1])

    try:
        columns, zone, y_start = read_sheet(image_path, n_questions)

        gray = cv2.cvtColor(cv2.imread(image_path), cv2.COLOR_BGR2GRAY)
        h = gray.shape[0]
        y_end = int(h * 0.97)

        answers = measure_grid(gray, columns, y_start, y_end, n_questions)

        detected = len(answers)
        print(f"\nRespuestas detectadas: {detected}/{n_questions}", file=sys.stderr)

        result = {str(k): v for k, v in sorted(answers.items())}
        print(json.dumps(result, ensure_ascii=False))

    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        import traceback
        traceback.print_exc()
        sys.exit(1)


if __name__ == '__main__':
    main()
