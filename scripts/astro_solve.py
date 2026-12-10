#!/usr/bin/env python3
"""
Comprueba los ejercicios de astronomía de un examen calculando el resultado con
la posición del Sol, y lo compara con la opción que el PDF marca en rojo.

Efemérides: algoritmo de Meeus (posicion aparente del Sol, error < 0,01°), sin
dependencias externas. Las opciones de estos ejercicios se diferencian en
décimas de minuto, así que se compara en minutos de arco y se dice la diferencia.

Uso
    python scripts/astro_solve.py            # resuelve los 7 del examen 1781
"""
import math
import sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from nav_calc import estima, distancia


# ── efemérides ──────────────────────────────────────────────────────────────
def juliano(y, m, d, h=0, mi=0, s=0):
    if m <= 2:
        y -= 1
        m += 12
    a = y // 100
    b = 2 - a + a // 4
    dia = d + (h + mi / 60 + s / 3600) / 24
    return int(365.25 * (y + 4716)) + int(30.6001 * (m + 1)) + dia + b - 1524.5


def sol(jd):
    """(GHA en grados, declinación en grados) del Sol aparente."""
    T = (jd - 2451545.0) / 36525.0
    L0 = 280.46646 + 36000.76983 * T + 0.0003032 * T * T
    M = 357.52911 + 35999.05029 * T - 0.0001537 * T * T
    Mr = math.radians(M)
    C = ((1.914602 - 0.004817 * T - 0.000014 * T * T) * math.sin(Mr)
         + (0.019993 - 0.000101 * T) * math.sin(2 * Mr)
         + 0.000289 * math.sin(3 * Mr))
    L = L0 + C
    Om = 125.04 - 1934.136 * T
    lam = math.radians(L - 0.00569 - 0.00478 * math.sin(math.radians(Om)))
    eps = math.radians(23.439291 - 0.0130042 * T)
    ra = math.degrees(math.atan2(math.cos(eps) * math.sin(lam), math.cos(lam))) % 360
    dec = math.degrees(math.asin(math.sin(eps) * math.sin(lam)))
    gmst = (280.46061837 + 360.98564736629 * (jd - 2451545.0)
            + 0.000387933 * T * T - T ** 3 / 38710000.0) % 360
    return (gmst - ra) % 360, dec


def hms(h, m, s=0):
    return math.degrees(0) + h + m / 60 + s / 3600


def grados_a_str(g):
    signo = '-' if g < 0 else ''
    g = abs(g)
    ent = int(g)
    return f"{signo}{ent}° {(g - ent) * 60:04.1f}'"


def dif_min(a, b):
    """Diferencia en minutos de arco entre dos cantidades angulares."""
    return abs(a - b) * 60


# ── ejercicios ──────────────────────────────────────────────────────────────
def p11():
    """Ortodrómica: distancia entre dos puntos."""
    l1, L1 = 33 + 40 / 60, -(12 + 16 / 60)
    l2, L2 = 41 + 25 / 60, -(53 + 7 / 60)
    p1, p2 = math.radians(l1), math.radians(l2)
    dL = math.radians(L2 - L1)
    cosd = math.sin(p1) * math.sin(p2) + math.cos(p1) * math.cos(p2) * math.cos(dL)
    d = math.degrees(math.acos(max(-1, min(1, cosd)))) * 60
    return d, 'millas'


def p13():
    """Altura estimada con declinación y ángulo en el polo dados."""
    l, dec, P = 33 + 22.8 / 60, 9 + 33.8 / 60, 54 + 42.7 / 60
    p, d, H = math.radians(l), math.radians(dec), math.radians(P)
    sena = math.sin(p) * math.sin(d) + math.cos(p) * math.cos(d) * math.cos(H)
    return math.degrees(math.asin(sena)), 'grados'


def p16():
    """HRB del ocaso del Sol (10 feb 2025, 12°49'S 050°20'E)."""
    lat, lon = -(12 + 49 / 60), 50 + 20 / 60
    # ocaso: altura verdadera del centro = -0,83° (refracción + semidiámetro).
    # Se busca el cruce de la TARDE: el de la mañana es el orto, no el ocaso.
    cruces = []
    prev = None
    for s in range(0, 24 * 3600, 5):
        jd = juliano(2025, 2, 10) + s / 86400
        gha, dec = sol(jd)
        lha = math.radians((gha + lon) % 360)
        p, d = math.radians(lat), math.radians(dec)
        senh = math.sin(p) * math.sin(d) + math.cos(p) * math.cos(d) * math.cos(lha)
        h = math.degrees(math.asin(max(-1, min(1, senh))))
        if prev is not None and (prev + 0.83) * (h + 0.83) < 0:
            cruces.append(s)
        prev = h
    s = cruces[-1] if cruces else None          # el último cruce del día = ocaso
    if s is None:
        return None, 'horas'
    huso = round(lon / 15)                   # el examen usa el huso, no la longitud exacta
    return (s / 3600 + huso) % 24, 'horas'


def p18():
    """Ángulo en el polo a HcG 11:23 del 3 abr 2025, l 38°22'N L 0°01,5'E."""
    lon = 1.5 / 60
    jd = juliano(2025, 4, 3, 11, 23)
    gha, dec = sol(jd)
    lha = (gha + lon) % 360
    P = lha if lha <= 180 else 360 - lha
    return P, 'grados'


def p19():
    """HRB del paso del Sol por el meridiano superior (8 jul 2025, 39°52'S 060°25'W)."""
    lon = -(60 + 25 / 60)
    mejor = None
    for s in range(0, 24 * 3600):
        jd = juliano(2025, 7, 8) + s / 86400
        gha, _ = sol(jd)
        lha = (gha + lon) % 360
        dif = min(lha, 360 - lha)
        if mejor is None or dif < mejor[0]:
            mejor = (dif, s)
    # HRB con el huso horario (ZD), no con la longitud exacta
    return (mejor[1] / 3600 + round(lon / 15)) % 24, 'horas'


def p17():
    """Ct y Ra a partir del Za del Sol en el orto (9 dic 2025, 40°00'N 20°00'W).

    El enunciado dice «a HcG 08 10 … obtenemos al orto del Sol»: el azimut que
    se tabula es el del instante del orto (altura 0), no el de las 08:10, y la
    diferencia de unos minutos junto al horizonte vale grados.
    """
    lat, lon, za = 40.0, -20.0, 130.0
    s_orto = None
    prev = None
    for s in range(6 * 3600, 12 * 3600, 5):
        jd = juliano(2025, 12, 9) + s / 86400
        gha, dec = sol(jd)
        lha = math.radians((gha + lon) % 360)
        p, d = math.radians(lat), math.radians(dec)
        senh = math.sin(p) * math.sin(d) + math.cos(p) * math.cos(d) * math.cos(lha)
        h = math.degrees(math.asin(max(-1, min(1, senh))))
        if prev is not None and prev < 0 <= h:
            s_orto = s
            break
        prev = h
    jd = juliano(2025, 12, 9) + (s_orto or 8 * 3600) / 86400
    gha, dec = sol(jd)
    lha = math.radians((gha + lon) % 360)
    p, d = math.radians(lat), math.radians(dec)
    senz = math.sin(p) * math.sin(d) + math.cos(p) * math.cos(d) * math.cos(lha)
    z = math.asin(max(-1, min(1, senz)))
    cosZv = (math.sin(d) - math.sin(p) * math.sin(z)) / (math.cos(p) * math.cos(z))
    Zv = math.degrees(math.acos(max(-1, min(1, cosZv))))
    if math.sin(lha) > 0:      # astro al oeste del meridiano (tarde)
        Zv = 360 - Zv
    return (Zv - za), Zv, (s_orto or 0) / 3600



def p20():
    """Situación por dos rectas de altura con traslado (19 may 2025).

    1ª observación a UT 12:32:50: Zv = 132,5° y Δa = −5,8' sobre la estima
    (35°10'N 25°18'W), navegando al Rv 282 a 11 nudos.
    2ª a UT 14:19:10: ai = 72°01,4', ei = +2,0, EO = 6 m, limbo inferior.
    """
    lat_e, lon_e = 35 + 10 / 60, -(25 + 18 / 60)

    # derrota entre las dos observaciones
    horas = ((14 * 3600 + 19 * 60 + 10) - (12 * 3600 + 32 * 60 + 50)) / 3600
    avance = 11 * horas

    # ── 1ª recta: centro en el GP del Sol, radio la distancia cenital ───────
    gha1, dec1 = sol(juliano(2025, 5, 19, 12, 32, 50))
    H1 = math.radians((gha1 + lon_e) % 360)
    p, d = math.radians(lat_e), math.radians(dec1)
    aeh = math.degrees(math.asin(math.sin(p) * math.sin(d) + math.cos(p) * math.cos(d) * math.cos(H1)))
    radio1 = (90 - (aeh - 5.8 / 60)) * 60          # Δa negativo ⇒ más lejos del GP
    gp1 = (dec1, -(gha1 if gha1 <= 180 else gha1 - 360))
    gp1a = estima(gp1[0], gp1[1], 282, avance)     # trasladar la recta = mover su GP

    # ── 2ª observación: altura verdadera ───────────────────────────────────
    ai, ei = 72 + 1.4 / 60, 2.0 / 60
    dip = 1.76 * math.sqrt(6) / 60                 # EO 6 m
    h_aprox = ai + ei - dip
    refr = 1.02 / math.tan(math.radians(h_aprox + 10.3 / (h_aprox + 5.11))) / 60
    sd, par = 15.9 / 60, 0.15 / 60                 # semidiámetro (mayo) y paralaje
    av = ai + ei - dip - refr + sd + par
    radio2 = (90 - av) * 60

    gha2, dec2 = sol(juliano(2025, 5, 19, 14, 19, 10))
    gp2 = (dec2, -(gha2 if gha2 <= 180 else gha2 - 360))

    # referencia: estima trasladada
    lat_r, lon_r = estima(lat_e, lon_e, 282, avance)

    # ── corte de las dos circunferencias, buscando cerca de la estima ──────
    mejor = None
    for i in range(-300, 301):
        la = lat_r + i * 0.002
        for j in range(-600, 601):
            lo = lon_r + j * 0.004
            dif = (abs(distancia(la, lo, gp1a[0], gp1a[1]) - radio1)
                   + abs(distancia(la, lo, gp2[0], gp2[1]) - radio2))
            if mejor is None or dif < mejor[0]:
                mejor = (dif, (la, lo))
    return mejor[1], av, radio2



def main():
    print("Comprobación de los ejercicios de astronomía · examen 1781 (CY Valencia abr-2025)\n")

    d, _ = p11()
    print(f"P11 ortodrómica      calculado {d:8.1f} millas · marcada 1.978,9 → Δ {abs(d-1978.9):.1f} millas")

    a, _ = p13()
    print(f"P13 altura estimada  calculado {grados_a_str(a)} · marcada 34°32,9' → Δ {dif_min(a, 34+32.9/60):.1f}'")

    hrb, _ = p16()
    h, m = int(hrb), (hrb - int(hrb)) * 60
    print(f"P16 ocaso del Sol    calculado HRB {h:02d}:{int(m):02d}:{int((m-int(m))*60):02d} · marcada 18:09:38")

    P, _ = p18()
    print(f"P18 ángulo en el polo calculado {grados_a_str(P)} · marcada 10°01,4' → Δ {dif_min(P, 10+1.4/60):.1f}'")

    hrb, _ = p19()
    h, m = int(hrb), (hrb - int(hrb)) * 60
    print(f"P19 paso meridiano   calculado HRB {h:02d}:{int(m):02d}:{int((m-int(m))*60):02d} · marcada 12:06:54")

    sit, av, ae2 = p20()
    print(f"P20 dos rectas       calculado l {grados_a_str(sit[0])} L {grados_a_str(sit[1])} · marcada 35°20,9'N 25°43,2'W")

    ct, zv, _ = p17()
    print(f"P17 Ct y Ra          Zv calculado {zv:.1f}° → Ct = {zv-130:+.1f}° · marcada −9,5° (Ra 329,5)")


if __name__ == '__main__':
    main()
