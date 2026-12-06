#!/usr/bin/env python3
"""Extract questions from examenesnautica.com HTML pages (DOM-based)."""

import json
import re
import sys

from lxml import html


def extract_questions(html_path):
    doc = html.parse(html_path)
    questions = []

    for node in doc.xpath('//div[contains(@class,"qx")]'):
        p_nodes = node.xpath('./p')
        ol_nodes = node.xpath('./ol')
        if not p_nodes or not ol_nodes:
            continue

        stem_text = ' '.join(p_nodes[0].text_content().split())
        match = re.match(r'^(\d{1,2})\.\s*(.*)$', stem_text)
        if not match:
            continue
        order = int(match.group(1))
        stem = match.group(2).strip()

        options = []
        for li in ol_nodes[0].xpath('./li'):
            otext = ' '.join(li.text_content().split())
            # Strip leading letter marker like "A" / "A." / "A)"
            otext = re.sub(r'^[A-D][\.\)]?\s*', '', otext).strip()
            options.append(otext)

        if len(options) == 4 and stem:
            questions.append({
                'question_order': order,
                'question_text': stem,
                'options': options,
            })

    return sorted(questions, key=lambda q: q['question_order'])


if __name__ == '__main__':
    path, out = sys.argv[1], sys.argv[2]
    qs = extract_questions(path)
    print(f'Extracted {len(qs)} questions')
    for q in qs[:2]:
        print(f'  Q{q["question_order"]}: {q["question_text"][:70]}')
        for i, o in enumerate(q['options']):
            print(f'    {chr(65+i)}) {o[:55]}')
    missing = [n for n in range(1, 46) if n not in {q["question_order"] for q in qs}]
    print(f'Missing: {missing}')
    with open(out, 'w', encoding='utf-8') as f:
        json.dump(qs, f, indent=2, ensure_ascii=False)
