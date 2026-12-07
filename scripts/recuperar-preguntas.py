"""
Recupera las preguntas que el parser no detectó porque el número aparece
en el margen (no antes del texto).

Estrategia: para cada bloque numerado, si contiene MÁS de un grupo
"a) ... d)", el segundo grupo es una pregunta sin numerar → se asigna
el número siguiente.
"""

import re
import sys
import os
from importlib.machinery import SourceFileLoader

sys.path.insert(0, 'scripts')
p = SourceFileLoader('p', 'scripts/cataluna-parser.py').load_module()


def bloques_con_opciones(texto):
    """Devuelve [(numero_o_None, texto_pregunta, [opciones])]."""
    partes = re.split(r'(?:^|\n)\s*(\d{1,2})\.(?:-|\s)', texto)

    salida = []
    for i in range(1, len(partes) - 1, 2):
        num = int(partes[i])
        bloque = partes[i + 1]

        # Buscar TODOS los grupos de opciones dentro del bloque
        # Un grupo = a) ... b) ... c) ... d)
        inicios = [m.start() for m in re.finditer(r'(?:^|\n)\s*a\)', bloque)]
        if not inicios:
            continue

        for k, ini in enumerate(inicios):
            fin = inicios[k + 1] if k + 1 < len(inicios) else len(bloque)
            sub = bloque[ini:fin]

            # texto de la pregunta: entre el final del grupo anterior y "a)"
            if k == 0:
                texto_q = bloque[:ini].strip()
            else:
                # texto entre el final del grupo de opciones anterior y este "a)"
                prev_ini = inicios[k - 1]
                prev_fin = ini
                prev_sub = bloque[prev_ini:prev_fin]
                # el texto de la nueva pregunta va después de la última opción d)
                m_d = list(re.finditer(r'\n\s*d\)', prev_sub))
                if m_d:
                    resto = prev_sub[m_d[-1].end():].strip()
                    texto_q = resto
                else:
                    texto_q = ''

            ops = []
            for letra in 'abcd':
                pat = rf'{letra}\)\s*([\s\S]*?)(?=\n\s*[abcd]\)|$)'
                mm = re.search(pat, sub)
                ops.append(mm.group(1).strip() if mm else '')

            if not all(ops):
                continue

            salida.append({
                'num': num if k == 0 else None,
                'texto': p.clean_text(texto_q),
                'opciones': [p.clean_text(o) for o in ops],
            })

    return salida


if __name__ == '__main__':
    pdf = sys.argv[1]
    work = os.path.dirname(pdf) or 'scripts/tmp_vis'
    texto = p.pdf_to_text(pdf, os.path.join(work, 'rec.txt'))

    # Aplicar el mismo filtrado de líneas que el parser
    lineas = []
    for ln in texto.split('\n'):
        s = p.limpiar_simbolos(ln).strip()
        if not s:
            continue
        if p.WATERMARK.match(s) and len(s) <= 22:
            continue
        if p.FOOTER_RE.match(s):
            continue
        lineas.append(s)
    joined = '\n'.join(lineas)

    bloques = bloques_con_opciones(joined)
    print(f'Bloques con opciones: {len(bloques)}')
    sin_num = [b for b in bloques if b['num'] is None]
    print(f'Sin número (recuperables): {len(sin_num)}')

    for b in sin_num[:6]:
        print(f"\n  TEXTO: {b['texto'][:120]}")
        for i, o in enumerate(b['opciones']):
            print(f"    {'abcd'[i]}) {o[:70]}")
