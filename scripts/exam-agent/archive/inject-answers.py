#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
inject-answers.py

Inyecta respuestas leídas de OMR en un JSON de preguntas extraído.
"""

import json
import sys

def main():
    if len(sys.argv) < 3:
        print("Usage: python inject-answers.py <questions.json> <answers.json> [output.json]")
        sys.exit(1)
    
    questions_file = sys.argv[1]
    answers_file = sys.argv[2]
    output_file = sys.argv[3] if len(sys.argv) > 3 else questions_file.replace('.json', '_with_answers.json')
    
    # Load questions
    with open(questions_file, encoding='utf-8') as f:
        questions_data = json.load(f)
    
    # Load answers
    with open(answers_file, encoding='utf-8') as f:
        answers_data = json.load(f)
    
    answers = answers_data.get('answers', {})
    questions = questions_data if isinstance(questions_data, list) else questions_data.get('questions', [])
    
    if not isinstance(questions, list):
        print("❌ Questions must be a list or object with 'questions' key", file=sys.stderr)
        sys.exit(1)
    
    if not answers:
        print("❌ No answers found", file=sys.stderr)
        sys.exit(1)
    
    # Inject answers
    merged = 0
    missing = 0
    for q in questions:
        q_order = str(q.get('question_order', ''))
        if q_order in answers:
            answer_letter = answers[q_order].lower()
            # Map letter to index: a=0, b=1, c=2, d=3
            idx = ord(answer_letter) - ord('a')
            if 0 <= idx < len(q.get('options', [])):
                q['correct_index'] = idx
                merged += 1
            else:
                print(f"⚠️  Q{q_order}: invalid answer letter '{answer_letter}'", file=sys.stderr)
        else:
            missing += 1
    
    # Preserve structure
    if isinstance(questions_data, list):
        output_data = questions
    else:
        output_data = questions_data
        output_data['questions'] = questions
    
    # Write output
    with open(output_file, 'w', encoding='utf-8') as f:
        json.dump(output_data, f, indent=2, ensure_ascii=False)
    
    try:
        print(f"✅ Injected {merged} answers")
        if missing > 0:
            print(f"⚠️  {missing} questions without answers")
        print(f"💾 Saved to: {output_file}")
    except UnicodeEncodeError:
        print(f"[OK] Injected {merged} answers")
        if missing > 0:
            print(f"[WARN] {missing} questions without answers")
        print(f"[SAVE] Saved to: {output_file}")

if __name__ == '__main__':
    main()
