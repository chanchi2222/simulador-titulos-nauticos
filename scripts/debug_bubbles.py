"""
Genera imágenes de diagnóstico para ver exactamente
qué parte de la hoja está capturando el detector.
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageEnhance

def debug_zones(path):
    img = Image.open(path).convert('RGB')
    w, h = img.size
    print(f"Imagen: {w}x{h}")

    draw = ImageDraw.Draw(img)

    # Dibujar las zonas que estamos analizando
    # Zona 1: preguntas 1-25 (bloque izquierdo)
    zones = [
        {'color': 'red',   'left': 0.10, 'right': 0.52, 'top': 0.60, 'bottom': 0.97, 'label': 'P1-25'},
        {'color': 'blue',  'left': 0.53, 'right': 0.97, 'top': 0.60, 'bottom': 0.97, 'label': 'P26-50'},
    ]

    for z in zones:
        x0 = int(w * z['left'])
        x1 = int(w * z['right'])
        y0 = int(h * z['top'])
        y1 = int(h * z['bottom'])
        draw.rectangle([x0, y0, x1, y1], outline=z['color'], width=4)
        draw.text((x0+5, y0+5), z['label'], fill=z['color'])

    # Dividir la zona P1-25 en 25 franjas
    x0 = int(w * 0.10)
    x1 = int(w * 0.52)
    y0 = int(h * 0.60)
    y1 = int(h * 0.97)
    zone_h = y1 - y0
    franja_h = zone_h / 25

    for i in range(25):
        fy = int(y0 + i * franja_h)
        draw.line([(x0, fy), (x1, fy)], fill='green', width=1)
        draw.text((x0-30, fy), str(i+1), fill='green')

    # Guardar
    out = path.rsplit('.', 1)[0] + '_debug.jpg'
    img.save(out, quality=85)
    print(f"Guardado: {out}")

    # También guardar solo la zona de burbujas para analizar
    img2 = Image.open(path)
    crop_x0 = int(w * 0.08)
    crop_y0 = int(h * 0.58)
    crop_x1 = int(w * 0.55)
    crop_y1 = int(h * 0.98)
    crop = img2.crop((crop_x0, crop_y0, crop_x1, crop_y1))
    out2 = path.rsplit('.', 1)[0] + '_zone.jpg'
    crop.save(out2, quality=90)
    print(f"Zona recortada: {out2} ({crop.size[0]}x{crop.size[1]}px)")

if __name__ == '__main__':
    path = sys.argv[1]
    debug_zones(path)
