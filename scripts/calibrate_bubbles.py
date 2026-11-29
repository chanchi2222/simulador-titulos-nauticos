"""
Calibra automáticamente las posiciones de las burbujas
analizando la imagen real de la hoja de Andalucía.
"""
import sys
import json
import numpy as np
from PIL import Image, ImageEnhance

def analyze_image(path):
    img = Image.open(path).convert('L')
    enhancer = ImageEnhance.Contrast(img)
    img = enhancer.enhance(2.0)
    arr = np.array(img)
    h, w = arr.shape
    print(f"Imagen: {w}x{h}")

    # Buscar filas con alta densidad de píxeles oscuros
    # (las filas de burbujas tienen círculos oscuros)
    row_darkness = []
    for y in range(h):
        dark = np.sum(arr[y, :] < 120) / w
        row_darkness.append(dark)

    row_darkness = np.array(row_darkness)

    # Buscar columnas con alta densidad (posiciones de las burbujas a,b,c,d)
    col_darkness = []
    for x in range(w):
        dark = np.sum(arr[:, x] < 120) / h
        col_darkness.append(dark)

    col_darkness = np.array(col_darkness)

    # Encontrar las zonas más oscuras horizontalmente (donde están las burbujas)
    # Suavizar para encontrar picos
    window = 20
    smoothed_rows = np.convolve(row_darkness, np.ones(window)/window, mode='same')
    smoothed_cols = np.convolve(col_darkness, np.ones(window)/window, mode='same')

    # Top 50 filas más oscuras (zona de burbujas)
    top_rows = np.argsort(smoothed_rows)[-50:]
    top_rows.sort()
    print(f"\nZona vertical de burbujas: y={top_rows[0]}..{top_rows[-1]} ({top_rows[0]/h*100:.1f}%..{top_rows[-1]/h*100:.1f}%)")

    # Analizar la zona de burbujas: primera columna de preguntas
    # Recortar zona donde esperamos las burbujas (60-95% alto, 10-55% ancho)
    y0 = int(h * 0.60)
    y1 = int(h * 0.97)
    x0 = int(w * 0.10)
    x1 = int(w * 0.52)

    zone = arr[y0:y1, x0:x1]
    zh, zw = zone.shape

    print(f"\nZona analizada: ({x0},{y0}) -> ({x1},{y1})")
    print(f"Tamaño zona: {zw}x{zh}")

    # Analizar cada fila de la zona para encontrar los 25 grupos
    zone_row_dark = []
    for y in range(zh):
        dark = np.sum(zone[y, :] < 120) / zw
        zone_row_dark.append(dark)

    # Guardar análisis para visualización
    analysis = {
        'image_size': [w, h],
        'zone': [x0, y0, x1, y1],
        'zone_size': [zw, zh],
        'row_darkness_sample': zone_row_dark[::5],  # cada 5 filas
    }

    # Dividir en 25 franjas y analizar cada una
    print("\nAnálisis por franjas (25 filas de preguntas):")
    franja_h = zh / 25
    for i in range(25):
        fy0 = int(i * franja_h)
        fy1 = int((i+1) * franja_h)
        franja = zone[fy0:fy1, :]
        fh, fw = franja.shape

        # Dividir en 4 cuartos para las 4 opciones
        # Pero primero saltarnos el margen izquierdo (números de pregunta)
        margin = int(fw * 0.18)
        bzone = franja[:, margin:]
        bw = bzone.shape[1]
        quarter = bw // 4

        darkness = []
        for j in range(4):
            cell = bzone[:, j*quarter:(j+1)*quarter]
            dark_pct = np.sum(cell < 100) / cell.size * 100
            darkness.append(dark_pct)

        best = darkness.index(max(darkness))
        letters = ['a','b','c','d']
        detected = letters[best] if max(darkness) > 2.0 else '?'
        bars = ''.join(['█' if d == max(darkness) else '░' for d in darkness])
        print(f"  P{i+1:2d}: [{bars}] a={darkness[0]:.1f}% b={darkness[1]:.1f}% c={darkness[2]:.1f}% d={darkness[3]:.1f}%  → {detected}")

if __name__ == '__main__':
    path = sys.argv[1] if len(sys.argv) > 1 else None
    if not path:
        print("Uso: python calibrate.py <imagen.jpg>")
        sys.exit(1)
    analyze_image(path)
