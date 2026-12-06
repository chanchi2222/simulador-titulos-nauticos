#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""verify-exam.py — Verificación exhaustiva de un paquete de examen."""

import json
import re
import sys
import unicodedata

path = sys.argv[1] if len(sys.argv) > 1 else 'data/imports/murcia-2026-06-py/exam.json'
expected = int(sys.argv[2]) if len(sys.argv) > 2 else 40

exam = json.load(open(path, encoding='utf-8'))
problems = []
warnings = []

print('=' * 62)
print(f'VERIFICACIÓN: {path}')
print('=' * 62)

# 1. Recuento y orden
print(f'\n[1] RECUENTO')
print(f'    Preguntas: {len(exam)} (esperadas {expected})')
if len(exam) != expected:
    problems.append(f'Recuento: {len(exam)} != {expected}')
orders = [q['question_order'] for q in exam]
expected_orders = list(range(1, expected + 1))
if orders != expected_orders:
    missing = set(expected_orders) - set(orders)
    extra = set(orders) - set(expected_orders)
    problems.append(f'Orden irregular. Faltan: {sorted(missing)}, sobran: {sorted(extra)}')
    print(f'    ❌ Orden irregular: faltan {sorted(missing)}, sobran {sorted(extra)}')
else:
    print(f'    ✅ Orden 1..{expected} correcto')

# 2. Enunciados
print(f'\n[2] ENUNCIADOS')
empty_text = [q['question_order'] for q in exam if not (q.get('question_text') or '').strip()]
short_text = [q['question_order'] for q in exam if 0 < len((q.get('question_text') or '').strip()) < 10]
if empty_text:
    problems.append(f'Enunciados vacíos: {empty_text}')
    print(f'    ❌ Vacíos: {empty_text}')
else:
    print(f'    ✅ Ninguno vacío')
if short_text:
    warnings.append(f'Enunciados muy cortos: {short_text}')
    print(f'    ⚠️  Muy cortos: {short_text}')

# 3. Opciones
print(f'\n[3] OPCIONES')
bad_count = []
bad_empty = []
dup_opts = []
for q in exam:
    opts = q.get('options') or []
    if len(opts) != 4:
        bad_count.append((q['question_order'], len(opts)))
    if any(not (o or '').strip() for o in opts):
        bad_empty.append(q['question_order'])
    # Opciones duplicadas dentro de la misma pregunta
    norm = [re.sub(r'\s+', ' ', (o or '').strip().lower()) for o in opts]
    if len(set(norm)) < len(norm) and all(norm):
        dup_opts.append(q['question_order'])

if bad_count:
    problems.append(f'Preguntas sin 4 opciones: {bad_count}')
    print(f'    ❌ Sin 4 opciones: {bad_count}')
else:
    print(f'    ✅ Todas tienen 4 opciones')
if bad_empty:
    problems.append(f'Opciones vacías en: {bad_empty}')
    print(f'    ❌ Opciones vacías en: {bad_empty}')
else:
    print(f'    ✅ Ninguna opción vacía')
if dup_opts:
    warnings.append(f'Opciones duplicadas: {dup_opts}')
    print(f'    ⚠️  Opciones duplicadas: {dup_opts}')

# 4. Respuestas
print(f'\n[4] RESPUESTAS')
no_answer = [q['question_order'] for q in exam if q.get('correct_index') is None]
bad_index = [q['question_order'] for q in exam
             if q.get('correct_index') is not None and not (0 <= q['correct_index'] <= 3)]
if no_answer:
    problems.append(f'Sin respuesta: {no_answer}')
    print(f'    ❌ Sin respuesta: {no_answer}')
else:
    print(f'    ✅ Todas tienen respuesta')
if bad_index:
    problems.append(f'Índices fuera de rango: {bad_index}')
    print(f'    ❌ Índices inválidos: {bad_index}')

dist = {}
for q in exam:
    ci = q.get('correct_index')
    if ci is not None:
        dist['abcd'[ci]] = dist.get('abcd'[ci], 0) + 1
print(f'    Distribución: {dict(sorted(dist.items()))}')
if len(dist) == 1 and len(exam) > 5:
    problems.append('Todas las respuestas son la misma letra')
    print('    ❌ Todas la misma letra')
elif dist and max(dist.values()) > len(exam) * 0.5 and len(exam) > 10:
    warnings.append(f'Distribución muy desequilibrada: {dist}')
    print('    ⚠️  Distribución desequilibrada')

# 5. Módulos
print(f'\n[5] MÓDULOS')
no_module = [q['question_order'] for q in exam if not q.get('module')]
mod_dist = {}
for q in exam:
    m = q.get('module') or '(sin módulo)'
    mod_dist[m] = mod_dist.get(m, 0) + 1
if no_module:
    warnings.append(f'Sin módulo: {no_module}')
    print(f'    ⚠️  Sin módulo: {no_module}')
for m, n in sorted(mod_dist.items()):
    print(f'    {m}: {n}')

# 6. Texto sospechoso (restos de encabezados/pies)
print(f'\n[6] TEXTO SOSPECHOSO')
suspicious = re.compile(r'(P\.Y\.|P\.E\.R\.|P\.N\.B\.|C\.Y\.|Página \d+|\d+/\d+\s*$|Región de Murcia|Consejería|Dirección General)', re.I)
hits = []
for q in exam:
    for field, value in [('enunciado', q.get('question_text') or '')] + \
                        [('opción ' + 'abcd'[i], o or '') for i, o in enumerate(q.get('options') or [])]:
        if suspicious.search(value):
            hits.append((q['question_order'], field, suspicious.search(value).group(1)))
if hits:
    for h in hits[:15]:
        print(f'    ⚠️  Q{h[0]} {h[1]}: contiene "{h[2]}"')
    warnings.append(f'{len(hits)} restos de encabezado/pie')
else:
    print('    ✅ Sin restos visibles')

print()
print('=' * 62)
print('RESULTADO')
print('=' * 62)
if problems:
    print(f'❌ {len(problems)} PROBLEMA(S):')
    for p in problems:
        print(f'   - {p}')
else:
    print('✅ Sin problemas estructurales')
if warnings:
    print(f'\n⚠️  {len(warnings)} aviso(s):')
    for w in warnings:
        print(f'   - {w}')
sys.exit(1 if problems else 0)
