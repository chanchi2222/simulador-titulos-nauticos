#!/usr/bin/env python3
"""Align quiz answers with exam questions using fuzzy matching."""

import difflib
import json
import sys
import unicodedata
from lxml import html


def norm(text):
    text = unicodedata.normalize('NFKD', text or '')
    text = ''.join(c for c in text if not unicodedata.combining(c))
    text = ''.join(c.lower() if c.isalnum() else ' ' for c in text)
    return ' '.join(text.split())


def load_quiz_cards(html_path):
    doc = html.parse(html_path)
    cards = []
    for card in doc.xpath('//*[@data-correct]'):
        qt = card.xpath('.//*[contains(@class,"q-text")]')
        if qt:
            cards.append({'q': norm(qt[0].text_content()), 'correct': card.get('data-correct')})
    return cards


def align(quiz_path, exam_path, out_path, source, threshold=0.70):
    cards = load_quiz_cards(quiz_path)
    exam = json.load(open(exam_path, encoding='utf-8'))
    print(f'Quiz: {len(cards)} | Exam: {len(exam)}')

    matched = 0
    answers = {}
    for q in exam:
        target = norm(q['question_text'])
        if not cards:
            break
        scored = [(difflib.SequenceMatcher(None, target, c['q']).ratio(), c) for c in cards]
        scored.sort(key=lambda x: x[0], reverse=True)
        ratio, best = scored[0]
        target_tokens = set(target.split()[:15])
        best_tokens = set(best['q'].split()[:15])
        overlap = len(target_tokens & best_tokens) / max(1, len(target_tokens | best_tokens))
        accept = ratio >= threshold or overlap >= 0.65
        if accept:
            matched += 1
            answers[str(q['question_order'])] = best['correct']
        else:
            print(f'  NO Q{q["question_order"]} {ratio:.2f} {target[:55]}')

    print(f'Matched: {matched}/{len(exam)}')
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump({'answers': answers, 'source': source}, f, indent=2, ensure_ascii=False)
    return matched


if __name__ == '__main__':
    # Usage: python quiz-align.py quiz.html exam.json out.json "source"
    quiz, exam_path, out, source = sys.argv[1:]
    align(quiz, exam_path, out, source)
