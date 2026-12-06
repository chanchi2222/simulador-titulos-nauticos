#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
merge-exam.py

Fusiona un PDF de preguntas + JSON de respuestas leídas de OMR
en un examen completo.

Uso:
  python scripts/exam-agent/merge-exam.py \\
    --questions questions.pdf \\
    --answers answers.json \\
    --region Andalucía \\
    --year 2026 \\
    --month Marzo \\
    --license PER
"""

import argparse
import json
import sys
import subprocess
from pathlib import Path

def parse_args():
    p = argparse.ArgumentParser(description="Merge questions + answers into complete exam")
    p.add_argument("--questions", required=True, help="Questions PDF")
    p.add_argument("--answers", required=True, help="Answers JSON (from read-answer-sheet)")
    p.add_argument("--region", default="Andalucía")
    p.add_argument("--year", type=int, default=2026)
    p.add_argument("--month", default="Marzo")
    p.add_argument("--license", default="PER", choices=["PER", "PNB", "PY", "CY"])
    p.add_argument("--output", help="Output JSON (default: exam-{region}-{month}-{year}.json)")
    return p.parse_args()

def merge(questions_pdf, answers_json, region, year, month, license_type):
    """
    Calls agent.py to extract questions, then merges with answers JSON.
    """
    
    # Load answers
    with open(answers_json) as f:
        answers_data = json.load(f)
    answers = answers_data.get("answers", {})
    
    if not answers:
        print("❌ No answers found in JSON", file=sys.stderr)
        return None
    
    print(f"✅ Loaded {len(answers)} answers from {answers_json}")
    
    # Call agent.py to extract questions
    print(f"📄 Extracting questions from {questions_pdf}...")
    
    try:
        result = subprocess.run(
            [
                sys.executable,
                "scripts/exam-agent/agent.py",
                "--file", questions_pdf,
                "--region", region,
                "--year", str(year),
                "--month", month,
                "--license", license_type,
                "--output-json"
            ],
            capture_output=True,
            text=True,
            timeout=120
        )
        
        if result.returncode != 0:
            print("❌ agent.py failed:", result.stderr, file=sys.stderr)
            return None
        
        # Parse output (should be JSON on stdout)
        try:
            exam_data = json.loads(result.stdout)
        except json.JSONDecodeError:
            print("❌ agent.py output not JSON:", result.stdout[:200], file=sys.stderr)
            return None
        
    except subprocess.TimeoutExpired:
        print("❌ agent.py timed out", file=sys.stderr)
        return None
    except Exception as e:
        print(f"❌ Error calling agent.py: {e}", file=sys.stderr)
        return None
    
    # Merge answers into questions
    questions = exam_data.get("questions", [])
    if not questions:
        print("❌ No questions found", file=sys.stderr)
        return None
    
    print(f"✅ Extracted {len(questions)} questions from PDF")
    
    # Map answers by question_order
    for q in questions:
        q_order = q.get("question_order")
        if q_order and str(q_order) in answers:
            answer_letter = answers[str(q_order)].lower()
            # Find index of letter in options
            options = q.get("options", [])
            letter_idx = ord(answer_letter) - ord('a')  # a=0, b=1, c=2, d=3
            if 0 <= letter_idx < len(options):
                q["correct_index"] = letter_idx
            else:
                print(f"⚠️  Q{q_order}: invalid answer letter {answer_letter}", file=sys.stderr)
        else:
            print(f"⚠️  Q{q_order}: no answer found", file=sys.stderr)
    
    # Rebuild report
    merged = {
        "exam": exam_data.get("exam", {}),
        "questions": questions,
        "stats": {
            "total_questions": len(questions),
            "answers_merged": sum(1 for q in questions if q.get("correct_index") is not None),
        }
    }
    
    print(f"✅ Merged {merged['stats']['answers_merged']}/{len(questions)} answers")
    return merged

def main():
    args = parse_args()
    
    merged = merge(
        args.questions,
        args.answers,
        args.region,
        args.year,
        args.month,
        args.license
    )
    
    if not merged:
        sys.exit(1)
    
    # Output
    output = args.output or f"exam-{args.region}-{args.month}-{args.year}.json"
    with open(output, "w", encoding="utf-8") as f:
        json.dump(merged, f, indent=2, ensure_ascii=False)
    
    print(f"💾 Saved to: {output}")

if __name__ == "__main__":
    main()
