#!/usr/bin/env python3
"""
Calculadora de navegación para comprobar ejercicios de carta.

Estado de cada parte (importante: no todo está validado)

  VALIDADO   loxodromica()  — contrastado con la P34 del examen PY Comunitat
                             Valenciana Abril 2025: por latitud creciente da
                             R = 84,2° y 742 millas; por latitud media, que es
                             el método de clase, da R = 84° y 745 millas, que
                             es exactamente la opción marcada en el examen.
  CORREGIDO  estima()       — en rumbos 090/270 el cociente Δφ/Δψ se iba a cero
                             y devolvía la posición de salida sin avisar.
  NO VALIDADO  situaciones por demoras/distancias y corriente. Con las
                             coordenadas de faro que puedo conseguir
                             (OpenStreetMap y las de la carta que recuerdo) los
                             resultados contradicen el examen: la P35 sale con
                             Ihc = 12,6 nudos (imposible) y en la P32 la
                             geometría es imposible. Eso apunta a que las
                             posiciones de faro no son las de la carta 445
                             (Pta. Carbonera sale a 3-4 millas de sitio), no a
                             que el examen esté mal. No sirve para certificar
                             nada hasta meter las coordenadas oficiales.

Convenios
  · latitud/longitud en grados decimales (N y E positivas)
  · rumbos y demoras verdaderos, 0-360
  · distancias en millas náuticas (1' de arco de Ecuador = 1 milla)
"""
import math
import re

R_TIERRA = 3437.7468          # millas por radián


def _merc(phi):
    return math.log(math.tan(math.pi / 4 + phi / 2))


def _norm180(x):
    return (x + 180) % 360 - 180


def loxodromica(lat1, lon1, lat2, lon2):
    """(rumbo verdadero, distancia en millas). Latitud creciente (exacto)."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(_norm180(lon2 - lon1))
    dphi = p2 - p1
    dpsi = _merc(p2) - _merc(p1)
    q = dphi / dpsi if abs(dpsi) > 1e-9 else math.cos(p1)
    d = math.hypot(dphi, q * dl) * R_TIERRA
    return math.degrees(math.atan2(dl, dpsi)) % 360, d


def loxodromica_lat_media(lat1, lon1, lat2, lon2):
    """(rumbo, distancia) por latitud media — el método que se enseña en PY."""
    dphi = (lat2 - lat1) * 60
    apart = _norm180(lon2 - lon1) * 60 * math.cos(math.radians((lat1 + lat2) / 2))
    r = math.degrees(math.atan2(apart, dphi)) % 360
    return r, math.hypot(dphi, apart)


def estima(lat, lon, rumbo, distancia):
    """Posición de llegada navegando `distancia` millas al rumbo dado.

    Loxodrómica: Δφ = d·cos R; en Mercator Δψ = Δφ / cos φ, y Δλ = Δψ · tan R.
    (Antes usaba Δψ = d·sen R, que no es la relación correcta: el ida/vuelta
    devolvía un rumbo opuesto.)
    """
    d = distancia / R_TIERRA            # radianes
    r = math.radians(rumbo)
    p1 = math.radians(lat)
    dphi = d * math.cos(r)
    phi_media = p1 + dphi / 2                     # para el coseno del apartamiento
    dlam = d * math.sin(r) / math.cos(phi_media)
    return math.degrees(p1 + dphi), lon + math.degrees(dlam)


def demora(lat1, lon1, lat2, lon2):
    """Demora verdadera del punto 1 al punto 2."""
    return loxodromica(lat1, lon1, lat2, lon2)[0]


def distancia(lat1, lon1, lat2, lon2):
    return loxodromica(lat1, lon1, lat2, lon2)[1]


def rumbo_efectivo(ra, ct, ab):
    """Rv = Ra + Ct ± abatimiento (abatimiento positivo = a estribor)."""
    return (ra + ct + ab) % 360


def string_a_grados(txt):
    """'36° 11,0' N' → 36.1833 (grados y minutos, coma o punto decimal)."""
    m = re.search(r"(\d+)[°º]\s*([\d,\.]+)?'?\s*([NSEW])?", txt.strip(), re.I)
    if not m:
        raise ValueError(f'no entiendo la posición: {txt!r}')
    g = float(m.group(1))
    if m.group(2):
        g += float(m.group(2).replace(',', '.')) / 60
    if m.group(3) and m.group(3).upper() in 'SW':
        g = -g
    return g


if __name__ == '__main__':
    lat1, lon1 = 37 + 24.2 / 60, -(1 + 4.2 / 60)
    lat2, lon2 = 38 + 39.0 / 60, 14 + 33.6 / 60
    r1, d1 = loxodromica(lat1, lon1, lat2, lon2)
    r2, d2 = loxodromica_lat_media(lat1, lon1, lat2, lon2)
    print("P34 (37°24,2'N 001°04,2'W → 38°39,0'N 014°33,6'E)")
    print(f'  latitud creciente: R = {r1:.1f}°  d = {d1:.0f} millas')
    print(f'  latitud media:     R = {r2:.1f}°  d = {d2:.0f} millas   ← método de clase')
    print('  opción marcada:    R = 084°    d = 745 millas')
