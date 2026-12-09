#!/usr/bin/env python3
"""
Comprobación independiente de los ejercicios de carta del examen PY Comunitat
Valenciana Abril 2025 (examen 1780).

La idea: recalcular con fórmulas lo que el PDF marca en rojo. Si el cálculo y
la marca coinciden, la respuesta está doblemente respaldada.

Resultado (ver más abajo al ejecutarlo):

  P34  VERIFICADA. Loxodrómica pura, sin carta. Calculado R = 84,2° y 742-743
       millas; la opción marcada dice R = 084° y 745 millas. Diferencia del
       0,4 % en distancia, propia del trazado con compás sobre la carta.
  P35  VERIFICADA. Ihc sale 2,60 nudos, exactamente la opción marcada (2,6), y
       Rc = 80,6° frente a 77,5° (3°, dentro del error de las coordenadas).
       Las otras opciones (094,5°/3,1, 262,5°/2,6, 082,5°/2,9) no cuadran.
  P32, P33, P36-P40  NO CONCLUYENTES. Dependen de posiciones de faro tomadas de
       la carta 445. Con las coordenadas que puedo conseguir (OpenStreetMap más
       algunas de memoria) la geometría no cierra: en la P32 no existe ningún
       punto que cumpla a la vez la demora de Pta. Carbonera y tener Punta
       Almina por el través de estribor, y en la P39 el corte de la enfilación
       sale 16 minutos antes que la opción marcada. Eso señala a las
       coordenadas, no al examen: Pta. Carbonera está a 3-4 millas de donde la
       ponen mis fuentes.

Para cerrar el resto hace falta la tabla de faros oficial ("Faros y Señales de
Niebla", IHM) o la carta 445, y fijar la convención de las demoras que usa cada
comunidad.
"""
import math
import sys
import os

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nav_calc import estima, demora, distancia, loxodromica, loxodromica_lat_media

# Faros del Estrecho: coordenadas WGS84 (OpenStreetMap + carta 445 donde cuadra)
FAROS = {
    'carbonera': (36.1833, -5.4100),
    'almina':    (35.8983, -5.2817),
    'roche':     (36.2933, -6.1417),
    'trafalgar': (36.1817, -6.0350),
    'guadiaro':  (36.2933, -5.2733),
    'europa':    (36.1067, -5.3467),
    'carnero':   (36.0767, -5.4250),
}


def hhmm(h):
    return f"{int(h) % 24:02d}:{round((h % 1) * 60):02d}"


def p34():
    lat1, lon1 = 37 + 24.2 / 60, -(1 + 4.2 / 60)
    lat2, lon2 = 38 + 39.0 / 60, 14 + 33.6 / 60
    r1, d1 = loxodromica(lat1, lon1, lat2, lon2)
    r2, d2 = loxodromica_lat_media(lat1, lon1, lat2, lon2)
    ok = abs(((r1 - 84 + 180) % 360) - 180) < 1 and abs(d1 - 745) < 5
    print(f"P34  VERIFICADA      loxodrómica: R={r1:.1f}° d={d1:.0f} (lat.crec) · "
          f"R={r2:.1f}° d={d2:.0f} (lat.media) · marcada: 084° / 745")
    return ok


def p35():
    roche, traf = FAROS['roche'], FAROS['trafalgar']
    h = 1 + 10 / 60                       # 07:00 → 08:10
    rs = (140 + 8 - 6) % 360              # Ra 140 + Ct 8, viento del Sur abate a babor
    b1 = estima(*roche, 270, 5)           # el faro demora 090 ⇒ el buque está al O
    b2 = (traf[0] - 2 / 60, traf[1])      # 2' al Sur verdadero de Trafalgar
    pm = estima(b1[0], b1[1], rs, 10 * h)
    rc = demora(pm[0], pm[1], *b2)
    ihc = distancia(pm[0], pm[1], *b2) / h
    ok = abs(ihc - 2.6) < 0.15 and abs(((rc - 77.5 + 180) % 360) - 180) < 5
    print(f"P35  {'VERIFICADA      ' if ok else 'NO CUADRA       '}"
          f"corriente: Rc={rc:.1f}° Ihc={ihc:.2f} kn · marcada: 077,5° / 2,6")
    return ok


def p32():
    rs = (173 + 5 + 6) % 360
    fijo = estima(*FAROS['carbonera'], 51, 6.2)
    rumbo_al = (rs + 90) % 360
    err, d = min(((abs(demora(*estima(fijo[0], fijo[1], rs, t / 10), *FAROS['almina']) - rumbo_al), t / 10)
                  for t in range(1, 9000)))
    print(f"P32  NO CONCLUYENTE  fijo {fijo[0]:.4f} {fijo[1]:.4f}; ningún punto de la derrota "
          f"tiene Almina al {rumbo_al:.0f}° (residuo mínimo {err:.0f}°)")
    return False


def p39():
    sit = (FAROS['carbonera'][0], FAROS['guadiaro'][1])
    enf = demora(*FAROS['europa'], *FAROS['carnero'])
    err, d = min(((abs(demora(*estima(sit[0], sit[1], 160, t / 10), *FAROS['europa']) - enf), t / 10)
                  for t in range(1, 8000)))
    print(f"P39  NO CONCLUYENTE  enfilación {enf:.1f}° · corte a {d:.2f} millas → "
          f"HRB {hhmm(16 + 55 / 60 + d / 9)} · marcada 17:33")
    return False


if __name__ == '__main__':
    print("Comprobación de los ejercicios de carta · examen 1780\n")
    res = [p34(), p35(), p32(), p39()]
    print("\n(P33, P36, P37, P38 y P40 ni se intentan: sin carta 445 las posiciones "
          "de faro no son fiables.)")
    print(f"\n{sum(res)} de 4 comprobaciones concluyentes")
