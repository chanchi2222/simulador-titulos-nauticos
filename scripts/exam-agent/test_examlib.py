#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Pruebas básicas del pipeline examctl."""

import os
import sys
import unittest

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from examlib import (  # noqa: E402
    EXAM_SIZES,
    normalize_line_text,
    parse_questions_from_text,
    string_answers_from_text,
    table_answers_from_text,
    validate_exam,
)
from examctl import pair_key  # noqa: E402


class TableTests(unittest.TestCase):
    def test_pairs(self):
        text = "PLANTILLA\n1 A 2 B\n3.- C\n4) D\n5\nB"
        answers = table_answers_from_text(text, 5)
        self.assertEqual(answers, {1: "a", 2: "b", 3: "c", 4: "d", 5: "b"})

    def test_rejects_omr_rows(self):
        text = "1 a b c d 7 a b c d\n2 a b c d 8 a b c d"
        self.assertEqual(table_answers_from_text(text, 45), {})


class StringTests(unittest.TestCase):
    def test_string(self):
        letters = "ABCD" * 11 + "A"
        answers = string_answers_from_text("CLAVE: " + letters, 45)
        self.assertEqual(len(answers), 45)
        self.assertEqual(answers[1], "a")
        self.assertEqual(answers[45], "a")

    def test_rejects_single_letter(self):
        self.assertEqual(string_answers_from_text("A" * 60, 45), {})


class TextParserTests(unittest.TestCase):
    def test_parse(self):
        text = """1. ¿Qué es un imbornal?
a) Una válvula
b) Un agujero
c) Una vela
d) Un cabo

2. La parte sumergida se llama:
a) Obra viva
b) Obra muerta
c) Carena
d) Ninguna
"""
        questions = parse_questions_from_text(text, "PER", 45)
        self.assertEqual(len(questions), 2)
        self.assertEqual(questions[0]["question_text"], "¿Qué es un imbornal?")
        self.assertEqual(questions[0]["options_text"]["b"], "Un agujero")
        self.assertEqual(questions[1]["options_text"]["a"], "Obra viva")

    def test_numbering(self):
        self.assertTrue(normalize_line_text("1 Adrizar es la acción").startswith("1. "))
        self.assertTrue(normalize_line_text("12, Texto").startswith("12. "))


class ValidationTests(unittest.TestCase):
    def test_missing_answers_are_review(self):
        exam = [
            {
                "question_order": 1,
                "question_text": "Pregunta",
                "options": ["a", "b", "c", "d"],
                "correct_index": None,
            }
        ]
        review = validate_exam(exam, 45, "manual", {})
        self.assertEqual(review["status"], "review")
        self.assertFalse(review["errors"])

    def test_empty_options_fail(self):
        exam = [
            {
                "question_order": 1,
                "question_text": "Pregunta",
                "options": [],
                "correct_index": None,
            }
        ]
        review = validate_exam(exam, 1, "manual", {})
        self.assertEqual(review["status"], "failed")


class PairingTests(unittest.TestCase):
    def test_pair_key(self):
        question = "2026_1-C_PER_modelo_A.pdf"
        answer = "2026_1-SOL_PER_modelo_A_1_OCR.pdf"
        self.assertEqual(pair_key(question), pair_key(answer))


class ExamSizeTests(unittest.TestCase):
    def test_sizes(self):
        self.assertEqual(EXAM_SIZES["PER"], 45)
        self.assertEqual(EXAM_SIZES["PNB"], 27)


if __name__ == "__main__":
    unittest.main()
