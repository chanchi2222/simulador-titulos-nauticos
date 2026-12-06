#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
fix-answers.py - Corrige los errores de respuestas en exam_complete.json
"""

import json
import sys

# Correcciones necesarias (question_order -> nuevo correct_index)
FIXES = {
    1: 2,    # C (era A -> 0)
    9: 0,    # A (era B -> 1)
    20: 2,   # C (era B -> 1)
    26: 1,   # B (era C -> 2)
    31: 1,   # B (era C -> 2)
    34: 0,   # A (era C -> 2)
    37: 1,   # B (era C -> 2)
}

SPECIAL_FIXES = {
    27: {
        "issue": "Opción C incompleta",
        "note": "Se debe recuperar del PDF original"
    },
    42: {
        "issue": "Faltan signos negativos en A y B",
        "note": "Cambiar a -9º y -6º"
    }
}

with open('scripts/exam-agent/output/andalucia_2026_marzo_PER/exam_complete.json', encoding='utf-8') as f:
    data = json.load(f)

print("[FIX] Corrigiendo respuestas...")
fixed_count = 0

for q in data:
    q_order = q.get('question_order')
    if q_order in FIXES:
        old = q.get('correct_index')
        new = FIXES[q_order]
        q['correct_index'] = new
        print(f"  Q{q_order}: {old} -> {new} ({chr(97+old)} -> {chr(97+new)})")
        fixed_count += 1
    elif q_order in SPECIAL_FIXES:
        issue = SPECIAL_FIXES[q_order]
        print(f"  Q{q_order}: [PENDING] {issue['issue']} ({issue['note']})")

with open('scripts/exam-agent/output/andalucia_2026_marzo_PER/exam_complete.json', 'w', encoding='utf-8') as f:
    json.dump(data, f, indent=2, ensure_ascii=False)

print(f"\n[OK] {fixed_count} respuestas corregidas")
print(f"[PENDING] 2 problemas pendientes: Q27 (texto incompleto), Q42 (signos)")
