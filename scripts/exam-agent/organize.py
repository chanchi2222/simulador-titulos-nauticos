#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
organize.py — ordena el proyecto de importación de exámenes.

Acciones:
  1. Copia a data/imports solo los paquetes finales (un examen por convocatoria).
  2. Mueve duplicados y pruebas a data/archive-imports.
  3. Archiva scripts obsoletos en scripts/exam-agent/archive.
  4. Elimina temporales (__pycache__, output, .tmp-exam).

Uso:
  python scripts/exam-agent/organize.py --dry-run
  python scripts/exam-agent/organize.py
"""

import argparse
import json
import os
import shutil

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
SRC = os.path.join(ROOT, '.tmp-exam', 'imports')
DATA = os.path.join(ROOT, 'data')
KEEP = os.path.join(DATA, 'imports')
ARCHIVE = os.path.join(DATA, 'archive-imports')

# Paquete final -> nombre limpio en data/imports
FINAL = {
    'andalucia-2026-03-per-a': 'andalucia-2026-03-per-a',
    'asturias-2026-01-per': 'asturias-2026-01-per',
    'asturias-2026-05-per': 'asturias-2026-05-per',
    'ceuta-2019-10-per-a': 'ceuta-2019-10-per-a',
    'dgmm-2026-11-per-test04': 'dgmm-2026-11-per-test04',
    'dgmm-2026-11-pnb-test02': 'dgmm-2026-11-pnb-test02',
    'murcia-2026-03-per-scanned': 'murcia-2026-03-per-scanned',
    'murcia-2026-06-per': 'murcia-2026-06-per',
    'murcia-2026-06-pnb': 'murcia-2026-06-pnb',
    'galicia-2026-06-per-ocr': 'galicia-2026-06-per',
    'canarias-2026-06-per-new': 'canarias-2026-06-per',
    'melilla-2026-06-per': 'melilla-2026-06-per',
    'cataluna-2026-06-per-qs': 'cataluna-2026-06-per',
    'baleares-2026-09-per-e': 'baleares-2026-09-per',
    'valencia-2026-10-per': 'valencia-2026-10-per',
    'euskadi-2026-11-per-reducido': 'euskadi-2026-11-per',
}

# Scripts obsoletos de scripts/exam-agent -> archive/
OBSOLETE_AGENT = [
    'agent.js',
    'fix-answers.py',
    'inject-answers.py',
    'merge-exam.py',
    'read-answer-sheet.mjs',
    'read-answer-sheet-local.mjs',
    'session.json',
    'sources.json',
    'VISION-FLOW.md',
]

# Scripts obsoletos de scripts/ -> scripts/archive/
OBSOLETE_SCRIPTS = [
    'import-exam-auto.js',
    'import-exam.js',
    'pdf-extractor.js',
    'groq-parser.js',
    'gemini-parser.js',
    'read_answer_sheet.py',
    'mundobarco-agent.js',
    'mundobarco-session.json',
]

# Basura a borrar
JUNK = [
    '.tmp-exam',
    '-l.txt',
    os.path.join('scripts', 'exam-agent', '__pycache__'),
    os.path.join('scripts', 'exam-agent', 'output'),
]

# Docs sueltos de raíz -> docs/
DOCS = [
    'AUTOMACION-ANDALUCIA-2026-03.md',
    'EXAMEN-VALIDADO-ANDALUCIA-2026-03.md',
]


def move(src, dst, dry):
    if not os.path.exists(src):
        return False
    print(f'  {"[dry] " if dry else ""}mv {os.path.relpath(src, ROOT)} -> {os.path.relpath(dst, ROOT)}')
    if not dry:
        os.makedirs(os.path.dirname(dst), exist_ok=True)
        if os.path.exists(dst):
            if os.path.isdir(dst):
                shutil.rmtree(dst)
            else:
                os.remove(dst)
        shutil.move(src, dst)
    return True


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--dry-run', action='store_true')
    args = ap.parse_args()
    dry = args.dry_run

    os.makedirs(KEEP, exist_ok=True)
    os.makedirs(ARCHIVE, exist_ok=True)

    print('== 1. Paquetes finales -> data/imports ==')
    used = set()
    for src_name, dst_name in FINAL.items():
        src = os.path.join(SRC, src_name)
        if not os.path.isdir(src):
            print(f'  [skip] no existe: {src_name}')
            continue
        review = os.path.join(src, 'review.json')
        if os.path.isfile(review):
            r = json.load(open(review, encoding='utf-8'))
            print(f'  {src_name} -> {dst_name}  ({r.get("status")}, {r.get("answers")}/{r.get("expected")})')
        used.add(src_name)
        move(src, os.path.join(KEEP, dst_name), dry)

    print('\n== 2. Duplicados y pruebas -> data/archive-imports ==')
    if os.path.isdir(SRC):
        for name in sorted(os.listdir(SRC)):
            path = os.path.join(SRC, name)
            if not os.path.isdir(path) or name in used:
                continue
            move(path, os.path.join(ARCHIVE, name), dry)

    print('\n== 3. Scripts obsoletos de exam-agent -> archive ==')
    agent_dir = os.path.join(ROOT, 'scripts', 'exam-agent')
    for name in OBSOLETE_AGENT:
        move(os.path.join(agent_dir, name), os.path.join(agent_dir, 'archive', name), dry)

    print('\n== 4. Scripts obsoletos de scripts/ -> archive ==')
    scripts_dir = os.path.join(ROOT, 'scripts')
    for name in OBSOLETE_SCRIPTS:
        move(os.path.join(scripts_dir, name), os.path.join(scripts_dir, 'archive', name), dry)

    print('\n== 5. Docs sueltos -> docs/ ==')
    for name in DOCS:
        move(os.path.join(ROOT, name), os.path.join(ROOT, 'docs', name), dry)

    print('\n== 6. Basura ==')
    for rel in JUNK:
        path = os.path.join(ROOT, rel)
        if not os.path.exists(path):
            continue
        size = 0
        if os.path.isdir(path):
            size = sum(
                os.path.getsize(os.path.join(dp, f))
                for dp, _, fs in os.walk(path) for f in fs
            )
        print(f'  {"[dry] " if dry else ""}rm {rel} ({size / 1e6:.1f} MB)')
        if not dry:
            shutil.rmtree(path, ignore_errors=True) if os.path.isdir(path) else os.remove(path)

    print('\nHecho.' if not dry else '\nDry-run: nada modificado.')


if __name__ == '__main__':
    main()
