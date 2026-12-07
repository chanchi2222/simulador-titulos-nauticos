"""
Importador por lotes de exámenes de Cataluña (mundobarco.com).
Descarga exámenes + hojas de respuestas, extrae preguntas (texto) y
respuestas (marcas rojas), y guarda el resultado en JSON.

Uso: python scripts/cataluna-batch.py 2026
"""

import re
import os
import sys
import json
import time
import urllib.request
import urllib.error
import subprocess
import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from importlib.machinery import SourceFileLoader
parser_mod = SourceFileLoader('catparser', 'scripts/cataluna-parser.py').load_module()

UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/120.0.0.0'
OUT_DIR = 'scripts/tmp_vis/batch'
os.makedirs(OUT_DIR, exist_ok=True)


def fetch(url, dest=None, referer='https://mundobarco.com/', retries=4):
    """Descarga con reintentos y espera exponencial (mundobarco limita a 429)."""
    last = None
    for intento in range(retries):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': UA, 'Referer': referer})
            data = urllib.request.urlopen(req, timeout=90).read()
            if dest:
                with open(dest, 'wb') as f:
                    f.write(data)
            return data
        except urllib.error.HTTPError as e:
            last = e
            if e.code == 429:
                espera = 5 * (intento + 1) ** 2   # 5, 20, 45 s
                print(f'   ⏳ 429, esperando {espera}s...')
                time.sleep(espera)
                continue
            raise
        except Exception as e:
            last = e
            time.sleep(3)
    raise last if last else RuntimeError('descarga fallida')


def get_pairs(year):
    url = f'https://mundobarco.com/examenes-pdf/cataluna/{year}'
    html = fetch(url).decode('utf-8', errors='ignore')

    items = re.findall(
        r'href="/examenes-pdf/descargar/(\d+)"[^>]*title="(Examen|Respuestas)\s+([^"]+)"', html)

    seen = {}
    for pid, kind, info in items:
        # clave: tipo + convocatoria + examen n
        key = info.strip()
        if kind == 'Respuestas':
            key = key.replace('Respuestas ', '')
        if key not in seen:
            seen[key] = {'info': info}
        if kind == 'Examen':
            seen[key]['exam'] = pid
        else:
            seen[key]['sol'] = pid

    return [(k, v) for k, v in seen.items() if v.get('exam')]


def main():
    year = sys.argv[1] if len(sys.argv) > 1 else '2026'
    pairs = get_pairs(year)
    print(f'Cataluña {year}: {len(pairs)} exámenes encontrados\n')

    resultados = []

    for info, ids in pairs:
        exam_id = ids['exam']
        sol_id = ids.get('sol')

        # Titulación
        m = re.search(r'(PER|PNB|Patrón de Yate|Capitán de Yate)', info)
        raw = m.group(1) if m else '?'
        lic = {'PER': 'PER', 'PNB': 'PNB', 'Patrón de Yate': 'PY', 'Capitán de Yate': 'CY'}.get(raw, '?')

        n_questions = {'PER': 45, 'PNB': 27, 'PY': 40, 'CY': 40}.get(lic, 45)

        work = os.path.join(OUT_DIR, f'{exam_id}')
        os.makedirs(work, exist_ok=True)

        exam_pdf = os.path.join(work, 'exam.pdf')
        sol_pdf = os.path.join(work, 'sol.pdf')

        print(f'{info[:55]:<55} {lic:<4} exam={exam_id} sol={sol_id or "-"}')

        try:
            if not os.path.exists(exam_pdf):
                fetch(f'https://mundobarco.com/examenes-pdf/descargar/{exam_id}', exam_pdf)
            if sol_id and not os.path.exists(sol_pdf):
                fetch(f'https://mundobarco.com/examenes-pdf/descargar/{sol_id}', sol_pdf)
        except Exception as e:
            print(f'   ERROR descarga: {e}')
            continue

        # Preguntas
        try:
            questions = parser_mod.extract_questions(exam_pdf, work, n_questions)
        except Exception as e:
            print(f'   ERROR preguntas: {e}')
            questions = []

        # Respuestas
        answers = {}
        if sol_id and os.path.exists(sol_pdf):
            try:
                answers = parser_mod.extract_answers(sol_pdf, work, n_questions)
            except Exception as e:
                print(f'   ERROR respuestas: {e}')

        ok = len(questions) >= n_questions * 0.9 and len(answers) >= n_questions * 0.9

        print(f'   preguntas: {len(questions)}/{n_questions}  respuestas: {len(answers)}/{n_questions}  {"✅" if ok else "⚠️"}')

        resultados.append({
            'info': info, 'license': lic, 'exam_id': exam_id, 'sol_id': sol_id,
            'year': int(year), 'n_expected': n_questions,
            'questions': questions, 'answers': answers, 'ok': ok,
        })

        time.sleep(3.5)

    path = os.path.join(OUT_DIR, f'cataluna-{year}.json')
    json.dump(resultados, open(path, 'w', encoding='utf-8'), ensure_ascii=False, indent=2)

    validos = [r for r in resultados if r['ok']]
    print(f'\n{"="*60}')
    print(f'VÁLIDOS para importar: {len(validos)} de {len(resultados)}')
    print(f'Guardado: {path}')
    for r in validos:
        print(f'  ✅ {r["info"][:50]:<50} {r["license"]}')


if __name__ == '__main__':
    main()

