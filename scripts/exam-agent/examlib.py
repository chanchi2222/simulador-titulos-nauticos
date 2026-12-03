#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
examlib.py — motor genérico de importación de exámenes náuticos.

No está atado a una comunidad: recibe un PDF de preguntas y una fuente de
respuestas (PDF, JPG o JSON) y elige el adaptador adecuado.

Adaptadores de respuestas:
  - json       : respuestas ya extraídas
  - table      : plantilla de texto (1 A, 2 B, ...)
  - underline  : respuesta subrayada en el PDF de preguntas
  - omr        : hoja de burbujas escaneada (config por comunidad)
  - vision     : genera recortes + prompt para un modelo con visión
  - manual     : deja el examen en revisión

El objetivo es que una comunidad nueva solo necesite configuración, no código.
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import xml.etree.ElementTree as ET
from typing import Any
from urllib.parse import urljoin

import numpy as np
from PIL import Image
from lxml import html as lxml_html

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import agent  # noqa: E402  (reutiliza extracción/validación ya probadas)

EXAM_SIZES = {"PER": 45, "PNB": 27, "PY": 40, "CY": 40}
LETTERS = "abcd"


class PipelineError(Exception):
    """Error controlado del pipeline."""


def log(msg: str = "") -> None:
    print(msg, flush=True)


def norm_region(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "")
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"\s+", " ", text).strip().lower()


def sha256(path: str) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def load_communities(path: str | None = None) -> dict[str, Any]:
    """Carga communities.json en formato v1 (lista) o v2 (dict)."""
    path = path or os.path.join(HERE, "communities.json")
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)

    if isinstance(data, dict) and isinstance(data.get("communities"), dict):
        return data

    items = data.get("communities", []) if isinstance(data, dict) else data
    if isinstance(items, list):
        return {
            "version": data.get("version", "1.0") if isinstance(data, dict) else "1.0",
            "communities": {item["region"]: item for item in items},
        }
    raise PipelineError(f"Formato de comunidades no reconocido: {path}")


def get_community(region: str, communities_file: str | None = None) -> dict[str, Any]:
    data = load_communities(communities_file)
    wanted = norm_region(region)
    for name, cfg in data["communities"].items():
        if norm_region(name) == wanted or norm_region(cfg.get("region", "")) == wanted:
            return {"name": name, **cfg}
    return {"name": region, "region": region, "answer_format": "auto", "status": "unknown"}


# ── preguntas ────────────────────────────────────────────────────────────────

def normalize_line_text(text: str) -> str:
    """Normaliza variantes de numeración/opciones de otras comunidades."""
    text = re.sub(r"^\s*(?:PREGUNTA|Pregunta)\s+(\d{1,3})\s*[.:\-]?\s*", r"\1. ", text)
    text = re.sub(r"^\s*(\d{1,3})\s*[º°]\s*", r"\1. ", text)
    # OCR a veces lee "12," en lugar de "12."
    text = re.sub(r"^\s*(\d{1,3})\s*[,;:]\s+", r"\1. ", text)
    # Formato DGMM: "1 Adrizar es la acción de:" (sin punto ni paréntesis).
    text = re.sub(r"^\s*(\d{1,3})\s+(?=[A-ZÁÉÍÓÚÑ¿¡])", r"\1. ", text)
    text = re.sub(r"^\s*\(([a-dA-D])\)\s*", r"\1) ", text)
    return text


def detect_question_columns(lines: list[dict], pages: dict[int, str]) -> int:
    """Devuelve 2 si detecta numeración de preguntas en ambas mitades."""
    numbers_left = 0
    numbers_right = 0
    for line in lines:
        if not re.match(r"^\s*\d{1,3}\s*[.\-)]", normalize_line_text(line.get("text", ""))):
            continue
        page = line.get("page")
        if page not in pages:
            continue
        width = Image.open(pages[page]).width
        if line.get("x0", 0) < width / 2:
            numbers_left += 1
        else:
            numbers_right += 1
    return 2 if numbers_left >= 2 and numbers_right >= 2 else 1


def reorder_question_columns(lines: list[dict], pages: dict[int, str]) -> list[dict]:
    """Reordena una página a dos columnas: izquierda completa y luego derecha."""
    by_page: dict[int, list[dict]] = {}
    for line in lines:
        by_page.setdefault(line.get("page"), []).append(line)

    ordered: list[dict] = []
    for page in sorted(by_page):
        page_lines = by_page[page]
        if page not in pages:
            ordered.extend(sorted(page_lines, key=lambda l: (l.get("y0", 0), l.get("x0", 0))))
            continue
        width = Image.open(pages[page]).width
        mid = width / 2
        left = [line for line in page_lines if line.get("x0", 0) < mid]
        right = [line for line in page_lines if line.get("x0", 0) >= mid]
        ordered.extend(sorted(left, key=lambda l: (l.get("y0", 0), l.get("x0", 0))))
        ordered.extend(sorted(right, key=lambda l: (l.get("y0", 0), l.get("x0", 0))))
    return ordered


QUESTION_START = re.compile(r"^\s*(\d{1,3})\s*[.\-)]")


def _cluster_fragments(fragments: list[dict], column: int) -> list[dict]:
    fragments.sort(key=lambda f: ((f["y0"] + f["y1"]) / 2, f["x0"]))
    clusters: list[dict] = []
    for frag in fragments:
        yc = (frag["y0"] + frag["y1"]) / 2
        if clusters and abs(yc - clusters[-1]["yc"]) <= 8:
            clusters[-1]["items"].append(frag)
        else:
            clusters.append({"yc": yc, "items": [frag]})

    lines = []
    for cluster in clusters:
        items = sorted(cluster["items"], key=lambda f: f["x0"])
        text = agent.clean_line(" ".join(item["text"] for item in items))
        if not text:
            continue
        lines.append(
            {
                "page": items[0]["page"],
                "text": text,
                "x0": min(item["x0"] for item in items),
                "y0": min(item["y0"] for item in items),
                "x1": max(item["x1"] for item in items),
                "y1": max(item["y1"] for item in items),
                "column": column,
            }
        )
    return lines


def lines_from_xml_auto(
    pdf: str,
    workdir: str,
    pages: dict[int, str],
    force_columns: int | None = None,
) -> tuple[list[dict], int]:
    """Extrae líneas del XML y separa columnas antes de unir fragmentos.

    `agent.lines_from_xml` une fragmentos de la misma Y, lo que en un PDF a dos
    columnas mezcla la pregunta izquierda con la derecha. Aquí se separan.
    """
    xml_path = os.path.join(workdir, "exam.xml")
    subprocess.run(
        ["pdftohtml", "-xml", "-i", pdf, xml_path],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    root = ET.parse(xml_path).getroot()

    page_data = []
    two_columns = False
    for page in root.findall("page"):
        pno = int(page.get("number"))
        img_path = pages.get(pno)
        if not img_path:
            continue
        with Image.open(img_path) as im:
            iw, ih = im.size
        pw, ph = float(page.get("width")), float(page.get("height"))
        sx, sy = iw / pw, ih / ph

        fragments = []
        for text_node in page.findall("text"):
            text = agent.clean_line("".join(text_node.itertext()))
            if not text:
                continue
            try:
                left = float(text_node.get("left"))
                top = float(text_node.get("top"))
                width = float(text_node.get("width"))
                height = float(text_node.get("height"))
            except (TypeError, ValueError):
                continue
            fragments.append(
                {
                    "page": pno,
                    "text": text,
                    "x0": left * sx,
                    "y0": top * sy,
                    "x1": (left + width) * sx,
                    "y1": (top + height) * sy,
                }
            )

        mid = iw / 2
        left_numbers = sum(
            1 for frag in fragments if QUESTION_START.match(frag["text"]) and frag["x0"] < mid
        )
        right_numbers = sum(
            1 for frag in fragments if QUESTION_START.match(frag["text"]) and frag["x0"] >= mid
        )
        if left_numbers >= 2 and right_numbers >= 2:
            two_columns = True
        page_data.append((pno, iw, fragments))

    if force_columns is not None:
        two_columns = force_columns == 2

    lines: list[dict] = []
    for pno, iw, fragments in sorted(page_data):
        if two_columns:
            mid = iw / 2
            left = [frag for frag in fragments if frag["x0"] < mid]
            right = [frag for frag in fragments if frag["x0"] >= mid]
            lines.extend(_cluster_fragments(left, 0))
            lines.extend(_cluster_fragments(right, 1))
        else:
            lines.extend(_cluster_fragments(fragments, 0))

    return lines, (2 if two_columns else 1)


def split_question_sections(lines: list[dict]) -> list[dict]:
    """Separa un PDF con varios tests por encabezados 'EXAMEN DE ...'."""
    sections = []
    current = None
    for index, line in enumerate(lines):
        text = line.get("text", "").strip()
        if re.match(r"^EXAMEN\s+DE\b", text, re.IGNORECASE):
            current = {"title": text, "start": index, "code": None, "end": None}
            sections.append(current)
            continue
        match = re.search(r"C[oó]digo\s*(?:de\s*)?Test\s*(\d+)", text, re.IGNORECASE)
        if match and current is not None and current["code"] is None:
            current["code"] = int(match.group(1))
    for index, section in enumerate(sections):
        section["end"] = sections[index + 1]["start"] if index + 1 < len(sections) else len(lines)
    return sections


def select_test_section(
    lines: list[dict],
    license_type: str,
    test_code: str | None,
) -> list[dict]:
    sections = split_question_sections(lines)
    if not sections:
        return lines

    keywords = {
        "PER": "PATRON DE EMBARCACIONES DE RECREO",
        "PNB": "PATRON PARA NAVEGACION BASICA",
        "PY": "PATRON DE YATE",
        "CY": "CAPITAN DE YATE",
    }
    keyword = keywords.get(license_type, "")
    wanted = int(test_code) if test_code and str(test_code).strip().isdigit() else None

    candidates = []
    for section in sections:
        title = re.sub(r"[^A-ZÁÉÍÓÚÑ ]", "", section["title"].upper())
        title = title.replace("Á", "A").replace("É", "E").replace("Í", "I").replace("Ó", "O").replace("Ú", "U")
        if keyword and keyword not in title:
            continue
        if license_type == "PER" and "PNB LIBERADO" in title:
            continue
        if wanted is not None and section.get("code") != wanted:
            continue
        candidates.append(section)

    if not candidates:
        return lines
    # Si hay varias, la primera suele ser el test "normal" (sin variantes).
    selected = candidates[0]
    return lines[selected["start"]:selected["end"]]


def extract_questions(
    pdf_path: str,
    license_type: str,
    ocr_lang: str = "spa",
    dpi_vector: int = 100,
    dpi_ocr: int = 250,
    columns: str = "auto",
    test_code: str | None = None,
    expected_override: int | None = None,
    ocr_psm: str = "6",
) -> dict[str, Any]:
    """Extrae preguntas de un PDF vectorial o escaneado."""
    expected = expected_override or EXAM_SIZES.get(license_type, 45)
    workdir = tempfile.mkdtemp(prefix="examctl-")
    pages = agent.render_pages(pdf_path, workdir, dpi_vector)
    try:
        lines, xml_columns = lines_from_xml_auto(
            pdf_path,
            workdir,
            pages,
            None if columns == "auto" else int(columns),
        )
    except Exception as exc:
        log(f"   Aviso: pdftohtml falló ({exc}); se usará OCR.")
        lines, xml_columns = [], 1
    text_chars = sum(len(line["text"]) for line in lines)

    columns_used = xml_columns

    def prepare(raw_lines: list[dict], already_split: bool = False) -> list[dict]:
        nonlocal columns_used
        for line in raw_lines:
            line["text"] = normalize_line_text(line.get("text", ""))
        if columns == "auto":
            detected = detect_question_columns(raw_lines, pages)
            if already_split or detected == 2:
                columns_used = 2
            else:
                columns_used = 1
        else:
            columns_used = int(columns)
        if columns_used == 2 and not already_split:
            return reorder_question_columns(raw_lines, pages)
        return raw_lines

    lines = prepare(lines, already_split=xml_columns == 2)
    lines = select_test_section(lines, license_type, test_code)
    ocr_used = False
    ocr_conf = None
    questions = agent.parse_questions(lines, license_type)

    if text_chars < 500 or len(questions) < max(5, expected * 0.5):
        log(f"   PDF con poco texto ({text_chars} chars, {len(questions)} preguntas): OCR…")
        required = shutil.which("tesseract")
        if not required:
            raise PipelineError("El PDF necesita OCR pero tesseract no está instalado.")
        ocr_pages = agent.render_pages(pdf_path, workdir, dpi_ocr)
        ocr_lines = agent.lines_from_ocr(ocr_pages, ocr_lang, ocr_psm)
        if ocr_lines:
            pages = ocr_pages
            columns_used = 1
            lines = prepare(ocr_lines, already_split=False)
            lines = select_test_section(lines, license_type, test_code)
            ocr_used = True
            ocr_conf = sum(line["conf"] for line in lines) / len(lines)
            questions = agent.parse_questions(lines, license_type)
            text_chars = sum(len(line["text"]) for line in lines)

            # Escaneos mal segmentados: el texto OCR plano conserva mejor
            # la numeración y las opciones que las "líneas" de Tesseract.
            if len(questions) < expected * 0.8:
                plain = ocr_text_pages(pages, ocr_lang, ocr_psm)
                fallback = parse_questions_from_text(plain, license_type, expected)
                if len(fallback) > len(questions):
                    log(f"   OCR plano: {len(fallback)} preguntas recuperadas.")
                    questions = fallback
                    text_chars = len(plain)

    return {
        "questions": questions,
        "pages": pages,
        "ocr": ocr_used,
        "ocr_conf": ocr_conf,
        "columns": columns_used,
        "text_chars": text_chars,
        "workdir": workdir,
    }


def parse_questions_from_text(
    text: str,
    license_type: str,
    expected: int,
) -> list[dict]:
    """Parser de respaldo sobre texto OCR plano (sin depender de líneas)."""
    lines: list[str] = []
    for raw in text.splitlines():
        raw = raw.strip()
        if not raw:
            continue
        raw = re.sub(r"\s+([a-dA-D])\)\s+", r"\n\1) ", raw)
        lines.extend(part.strip() for part in raw.split("\n") if part.strip())

    skip = re.compile(
        r"^(CIUDAD|Consejer|Tfno|Fax|Correo|C/|TRIBUNAL|P[ÁA]GINA|PATR[ÓO]N DE|"
        r"EXAMEN|ELEMENTOS|NOMENCLATURA|SEGURIDAD|BALIZAMIENTO|REGLAMENTO|"
        r"MANIOBRA|EMERGENCIAS|METEOROLOG|TEOR[ÍI]A|CARTA)",
        re.IGNORECASE,
    )

    questions: dict[int, dict] = {}
    current = None
    option = None
    for line in lines:
        if skip.match(line):
            continue
        match = re.match(r"^(\d{1,3})\s*[.,;:)\-]+\s*(.*)$", line)
        if match and 1 <= int(match.group(1)) <= expected:
            current = int(match.group(1))
            option = None
            questions.setdefault(
                current, {"text": match.group(2).strip(), "options": {}}
            )
            continue
        match = re.match(r"^([a-dA-D])\s*[.)]\s*(.*)$", line)
        if match and current is not None:
            option = match.group(1).lower()
            questions[current]["options"][option] = match.group(2).strip()
            continue
        if current is not None:
            if option is not None:
                questions[current]["options"][option] += " " + line
            else:
                questions[current]["text"] += " " + line

    result = []
    for order in sorted(questions):
        q = questions[order]
        module = None
        if license_type == "PER":
            for start, end, name in agent.PER_RANGES:
                if start <= order <= end:
                    module = name
                    break
        result.append(
            {
                "question_order": order,
                "question_text": re.sub(r"\s+", " ", q["text"]).strip(),
                "options_text": {
                    letter: re.sub(r"\s+", " ", q["options"].get(letter, "")).strip()
                    for letter in "abcd"
                },
                "option_boxes": {letter: [] for letter in q["options"]},
                "module": module,
            }
        )
    return result


def ocr_text_pages(pages: dict[int, str], lang: str = "spa", psm: str = "6") -> str:
    exe = shutil.which("tesseract")
    if not exe:
        return ""
    chunks = []
    for pno in sorted(pages):
        proc = subprocess.run(
            [exe, pages[pno], "stdout", "-l", lang, "--psm", str(psm)],
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        chunks.append(proc.stdout)
    return "\n".join(chunks)


def normalize_questions(raw_questions: list[dict]) -> list[dict]:
    """Convierte la salida de agent.parse_questions al formato de examen."""
    out = []
    for q in raw_questions:
        options = [q.get("options_text", {}).get(letter, "") or "" for letter in LETTERS]
        # Algunas comunidades usan 3 opciones; si la cuarta está vacía, se recorta.
        while len(options) > 2 and not options[-1].strip():
            options.pop()
        out.append(
            {
                "question_order": q["question_order"],
                "question_text": q["question_text"],
                "options": options,
                "option_boxes": q.get("option_boxes", {}),
                "module": q.get("module"),
            }
        )
    return out


# ── respuestas: tabla de texto ────────────────────────────────────────────────

PAIR_RE = re.compile(
    r"(?<![\w])(\d{1,3})\s*[).:\-]*\s*([A-Da-d])(?![\w])(?!\s+[A-Da-d]\b)"
)
HEADER_RE = re.compile(
    r"^(pregunta|respuesta|n[ºo]|examen|plantilla|solucion|soluciones|clave|"
    r"cuestionario|modelo|convocatoria|per|pnb|patr[oó]n)\b",
    re.IGNORECASE,
)


def string_answers_from_text(text: str, expected: int) -> dict[int, str]:
    """Extrae una clave en cadena: 'ABCD...' (con espacios o saltos)."""
    candidates = []
    pattern = re.compile(r"(?<![A-Za-z])((?:[A-D][\s\-\.]*){%d,})" % expected)
    for match in pattern.finditer(text.upper()):
        letters = re.sub(r"[^A-D]", "", match.group(1))
        if len(letters) >= expected:
            candidates.append(letters[:expected])

    if not candidates:
        return {}
    best = max(candidates, key=len)
    if len(set(best)) == 1:
        return {}
    return {index + 1: letter.lower() for index, letter in enumerate(best)}


def extract_string_answers(
    pdf_path: str,
    expected: int,
    license_type: str | None = None,
    test_code: str | None = None,
) -> dict[int, str]:
    exe = shutil.which("pdftotext")
    if not exe:
        raise PipelineError("pdftotext no está disponible.")
    result = subprocess.run(
        [exe, "-layout", pdf_path, "-"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    text = result.stdout or ""
    if license_type or test_code:
        sections = split_answer_sections(text)
        if sections:
            keyword = {
                "PER": "PATRÓN DE EMBARCACIONES DE RECREO",
                "PNB": "PATRÓN PARA NAVEGACIÓN BÁSICA",
                "PY": "PATRÓN DE YATE",
                "CY": "CAPITÁN DE YATE",
            }.get(license_type or "PER", "")
            for section in sections:
                if keyword and keyword not in section.get("title", "").upper():
                    continue
                if test_code and section.get("code") != int(str(test_code).strip() or 0):
                    continue
                found = string_answers_from_text("\n".join(section["lines"]), expected)
                if found:
                    return found
    return string_answers_from_text(text, expected)


def table_answers_from_text(text: str, expected: int) -> dict[int, str]:
    answers: dict[int, str] = {}

    # Pares en la misma línea: "1 A   2 B", "1.- A", "1) A"
    for line in text.splitlines():
        line = line.strip()
        if not line or HEADER_RE.match(line):
            continue
        for match in PAIR_RE.finditer(line):
            n = int(match.group(1))
            letter = match.group(2).lower()
            if 1 <= n <= expected:
                answers.setdefault(n, letter)

    # Pares en líneas separadas: "1" / "A"
    lines = [line.strip() for line in text.splitlines() if line.strip()]
    for idx, line in enumerate(lines[:-1]):
        if re.fullmatch(r"\d{1,3}", line):
            n = int(line)
            candidate = lines[idx + 1]
            if 1 <= n <= expected and re.fullmatch(r"[A-Da-d]", candidate):
                answers.setdefault(n, candidate.lower())

    # Una hoja OMR con etiquetas "a b c d" no es una plantilla de texto:
    # si todas las respuestas salen iguales o hay filas de 4 letras, se descarta.
    if answers and len(answers) >= 5 and len(set(answers.values())) == 1:
        return {}
    option_rows = sum(
        1
        for line in lines
        if re.search(r"\b[abcd]\s+[abcd]\s+[abcd]\s+[abcd]\b", line, re.IGNORECASE)
    )
    if option_rows >= 3:
        return {}
    return answers


def split_answer_sections(text: str) -> list[dict]:
    """Separa una plantilla DGMM en secciones por examen y código de test."""
    sections: list[dict] = []
    current = None
    for line in text.splitlines():
        stripped = line.strip()
        if stripped.startswith("Respuestas al EXAMEN DE"):
            current = {"title": stripped[len("Respuestas al EXAMEN DE"):].strip(), "code": None, "lines": []}
            sections.append(current)
            continue
        match = re.search(r"C[oó]digo de Test\s*(\d+)", stripped, re.IGNORECASE)
        if match and current is not None:
            current["code"] = int(match.group(1))
            continue
        if current is not None:
            current["lines"].append(line)

    merged: dict[tuple, dict] = {}
    for section in sections:
        key = (section.get("title", ""), section.get("code"))
        if key in merged:
            merged[key]["lines"].extend(section["lines"])
        else:
            merged[key] = section
    return list(merged.values())


def section_answers(sections: list[dict], expected: int, license_type: str, test_code: str | None) -> dict[int, str]:
    keywords = {
        "PER": "PATRÓN DE EMBARCACIONES DE RECREO",
        "PNB": "PATRÓN PARA NAVEGACIÓN BÁSICA",
        "PY": "PATRÓN DE YATE",
        "CY": "CAPITÁN DE YATE",
    }
    keyword = keywords.get(license_type, "")
    wanted_code = int(test_code) if test_code and str(test_code).strip().isdigit() else None

    candidates = []
    for section in sections:
        title = section.get("title", "").upper()
        if keyword and keyword not in title:
            continue
        if license_type == "PY" and "EMBARCACIONES" in title:
            continue
        if wanted_code is not None and section.get("code") != wanted_code:
            continue
        parsed = table_answers_from_text("\n".join(section["lines"]), expected)
        if parsed:
            candidates.append((len(parsed), section.get("code"), parsed))

    if not candidates:
        return {}
    candidates.sort(key=lambda item: item[0], reverse=True)
    return candidates[0][2]


def extract_table_answers(
    pdf_path: str,
    expected: int,
    license_type: str | None = None,
    test_code: str | None = None,
) -> dict[int, str]:
    """Extrae una plantilla de respuestas de un PDF con texto."""
    exe = shutil.which("pdftotext")
    if not exe:
        raise PipelineError("pdftotext no está disponible.")
    result = subprocess.run(
        [exe, "-layout", pdf_path, "-"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    text = result.stdout or ""
    if len(text.strip()) < 20 and shutil.which("tesseract"):
        # Plantilla escaneada: OCR de respaldo.
        workdir = tempfile.mkdtemp(prefix="examctl-table-ocr-")
        try:
            pages = agent.render_pages(pdf_path, workdir, 200)
            lines = agent.lines_from_ocr(pages, "spa")
            text = "\n".join(line["text"] for line in lines)
        finally:
            shutil.rmtree(workdir, ignore_errors=True)
    if len(text.strip()) < 20:
        return {}
    if license_type or test_code:
        sections = split_answer_sections(text)
        if sections:
            selected = section_answers(sections, expected, license_type or "PER", test_code)
            if selected:
                return selected
    return table_answers_from_text(text, expected)


# ── respuestas: subrayado ────────────────────────────────────────────────────

def extract_underline_answers(
    questions: list[dict],
    pages: dict[int, str],
    ocr_used: bool,
) -> tuple[dict[int, str], dict[int, dict]]:
    detected = agent.detect_answers(questions, pages, ocr_used)
    answers: dict[int, str] = {}
    details: dict[int, dict] = {}
    for order, letters in detected.items():
        hits = [letter for letter, value in letters.items() if value]
        details[order] = {"hits": hits}
        if len(hits) == 1:
            answers[order] = hits[0]
    return answers, details


# ── respuestas: OMR configurado ──────────────────────────────────────────────

def ocr_words(image_path: str, lang: str = "spa") -> list[dict]:
    """Palabras OCR con coordenadas (TSV de Tesseract)."""
    exe = shutil.which("tesseract")
    if not exe:
        return []
    proc = subprocess.run(
        [exe, image_path, "stdout", "-l", lang, "--psm", "6", "tsv"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    words = []
    for row in proc.stdout.splitlines()[1:]:
        parts = row.split("\t")
        if len(parts) < 12:
            continue
        try:
            block, par, line = int(parts[2]), int(parts[3]), int(parts[4])
            left, top, width, height = int(parts[6]), int(parts[7]), int(parts[8]), int(parts[9])
            conf = float(parts[10])
        except ValueError:
            continue
        text = parts[11].strip()
        if not text:
            continue
        words.append(
            {
                "text": text,
                "x0": left,
                "y0": top,
                "x1": left + width,
                "y1": top + height,
                "conf": conf,
                "line": (block, par, line),
            }
        )
    return words


def color_name(value: str) -> str:
    value = (value or "").strip()
    if re.fullmatch(r"#[0-9a-fA-F]{6}", value):
        r = int(value[1:3], 16)
        g = int(value[3:5], 16)
        b = int(value[5:7], 16)
        if r >= 150 and g <= 90 and b <= 90:
            return "red"
    return "black"


def lines_with_colors(pdf: str, workdir: str, pages: dict[int, str]) -> list[dict]:
    """Líneas del PDF con marca de color (para respuestas en rojo)."""
    xml_path = os.path.join(workdir, "exam-color.xml")
    subprocess.run(
        ["pdftohtml", "-xml", "-i", pdf, xml_path],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    root = ET.parse(xml_path).getroot()
    lines: list[dict] = []
    for page in root.findall("page"):
        pno = int(page.get("number"))
        img_path = pages.get(pno)
        if not img_path:
            continue
        with Image.open(img_path) as im:
            iw, ih = im.size
        pw, ph = float(page.get("width")), float(page.get("height"))
        sx, sy = iw / pw, ih / ph
        fonts = {}
        for spec in page.findall("fontspec"):
            fonts[spec.get("id")] = color_name(spec.get("color", "#000000"))

        fragments = []
        for node in page.findall("text"):
            text = agent.clean_line("".join(node.itertext()))
            if not text:
                continue
            try:
                left = float(node.get("left"))
                top = float(node.get("top"))
                width = float(node.get("width"))
                height = float(node.get("height"))
            except (TypeError, ValueError):
                continue
            fragments.append(
                {
                    "page": pno,
                    "text": text,
                    "x0": left * sx,
                    "y0": top * sy,
                    "x1": (left + width) * sx,
                    "y1": (top + height) * sy,
                    "red": fonts.get(node.get("font"), "black") == "red",
                }
            )

        fragments.sort(key=lambda f: ((f["y0"] + f["y1"]) / 2, f["x0"]))
        clusters: list[dict] = []
        for frag in fragments:
            yc = (frag["y0"] + frag["y1"]) / 2
            if clusters and abs(yc - clusters[-1]["yc"]) <= 8:
                clusters[-1]["items"].append(frag)
            else:
                clusters.append({"yc": yc, "items": [frag]})
        for cluster in clusters:
            items = sorted(cluster["items"], key=lambda f: f["x0"])
            text = agent.clean_line(" ".join(item["text"] for item in items))
            if not text:
                continue
            lines.append(
                {
                    "page": pno,
                    "text": text,
                    "x0": min(item["x0"] for item in items),
                    "y0": min(item["y0"] for item in items),
                    "red": any(item["red"] for item in items),
                }
            )
    return lines


def answers_from_colors(lines: list[dict], expected: int) -> tuple[dict[int, str], dict[int, dict]]:
    questions: dict[int, dict] = {}
    current_q = None
    current_opt = None

    for line in lines:
        text = normalize_line_text(line.get("text", ""))
        match_q = agent.QUESTION_RE.match(text)
        if match_q:
            number = int(match_q.group(1))
            if 1 <= number <= expected:
                current_q = number
                current_opt = None
                questions.setdefault(number, {"options": {}})
                continue
        if current_q is None:
            continue
        match_o = agent.OPTION_RE.match(text)
        if match_o:
            letter = match_o.group(1).lower()
            current_opt = letter
            option = questions[current_q]["options"].setdefault(
                letter, {"red": False, "text": ""}
            )
            option["text"] = match_o.group(2).strip()
            option["red"] = option["red"] or line.get("red", False)
            continue
        if current_opt is not None:
            option = questions[current_q]["options"][current_opt]
            option["text"] = (option["text"] + " " + text).strip()
            option["red"] = option["red"] or line.get("red", False)

    answers: dict[int, str] = {}
    details: dict[int, dict] = {}
    for number, data in questions.items():
        red = [letter for letter, option in data["options"].items() if option.get("red")]
        details[number] = {"red": red}
        if len(red) == 1:
            answers[number] = red[0]
    return answers, details


def extract_color_answers(
    pdf: str,
    expected: int,
    dpi: int = 100,
) -> tuple[dict[int, str], dict[int, dict]]:
    workdir = tempfile.mkdtemp(prefix="examctl-color-")
    pages = agent.render_pages(pdf, workdir, dpi)
    lines = lines_with_colors(pdf, workdir, pages)
    return answers_from_colors(lines, expected)


def extract_omr_auto(
    source_path: str,
    expected: int,
    dpi: int = 200,
    lang: str = "spa",
    min_gap: float = 18,
) -> tuple[dict[int, str], dict[int, dict]]:
    """OMR sin coordenadas: localiza números y grupos 'a b c d' con OCR.

    Funciona con hojas de bloques/columnas distintas porque no asume una
    cuadrícula: empareja cada número con el grupo de cuatro letras que tiene a
    su derecha en la misma línea y muestrea el relleno de cada letra.
    """
    if source_path.lower().endswith(".pdf"):
        workdir = tempfile.mkdtemp(prefix="examctl-omr-auto-")
        pages = agent.render_pages(source_path, workdir, dpi)
    else:
        pages = {1: source_path}

    answers: dict[int, str] = {}
    details: dict[int, dict] = {}

    for page_no in sorted(pages):
        image = np.asarray(Image.open(pages[page_no]).convert("L"))
        words = ocr_words(pages[page_no], lang)

        # Grupos de cuatro letras a-d en la misma línea.
        groups = []
        by_line: dict[tuple, list[dict]] = {}
        for word in words:
            by_line.setdefault(word["line"], []).append(word)

        for line_words in by_line.values():
            line_words.sort(key=lambda w: w["x0"])
            index = 0
            while index < len(line_words):
                chunk = line_words[index:index + 4]
                letters = [re.sub(r"[^A-Za-z]", "", w["text"]).lower() for w in chunk]
                if len(chunk) == 4 and letters == ["a", "b", "c", "d"]:
                    groups.append(chunk)
                    index += 4
                else:
                    index += 1

        numbers = []
        for word in words:
            text = re.sub(r"[^\d]", "", word["text"])
            if text and text == word["text"].strip() and 1 <= int(text) <= expected:
                numbers.append((int(text), word))

        for order, number in numbers:
            if order in answers:
                continue
            best = None
            for group in groups:
                if not (group[0]["x0"] > number["x1"]):
                    continue
                yc_num = (number["y0"] + number["y1"]) / 2
                yc_grp = (group[0]["y0"] + group[0]["y1"]) / 2
                if abs(yc_num - yc_grp) > 14:
                    continue
                distance = group[0]["x0"] - number["x1"]
                if best is None or distance < best[0]:
                    best = (distance, group)
            if best is None:
                continue

            values = []
            for letter_word in best[1]:
                cx = (letter_word["x0"] + letter_word["x1"]) / 2
                cy = (letter_word["y0"] + letter_word["y1"]) / 2
                half = max(6, int((letter_word["y1"] - letter_word["y0"]) * 0.7))
                patch = image[
                    max(0, int(cy) - half):int(cy) + half,
                    max(0, int(cx) - half):int(cx) + half,
                ]
                values.append(float(patch.mean()) if patch.size else 255.0)

            best_index = int(np.argmin(values))
            ranked = sorted(values)
            gap = ranked[1] - ranked[0] if len(ranked) > 1 else 0.0
            details[order] = {"values": [round(v, 1) for v in values], "gap": round(gap, 1)}
            if gap >= min_gap:
                answers[order] = LETTERS[best_index]

    return answers, details


def extract_omr_answers(
    source_path: str,
    omr: dict[str, Any],
    expected: int,
) -> tuple[dict[int, str], dict[int, dict]]:
    """Lee una hoja de burbujas con coordenadas declaradas en la comunidad."""
    if not omr or not omr.get("blocks"):
        raise PipelineError("La comunidad no tiene configuración OMR.")

    dpi = int(omr.get("dpi", 150))
    if source_path.lower().endswith(".pdf"):
        workdir = tempfile.mkdtemp(prefix="examctl-omr-")
        pages = agent.render_pages(source_path, workdir, dpi)
        if not pages:
            raise PipelineError("No se pudo renderizar el PDF de respuestas.")
        image_path = pages[min(pages)]
    else:
        image_path = source_path

    image = np.asarray(Image.open(image_path).convert("L"))
    page_width = float(omr.get("page_width_pt", 595.2))
    scale = image.shape[1] / page_width
    letters = omr.get("letters", list(LETTERS))

    answers: dict[int, str] = {}
    details: dict[int, dict] = {}
    box = int(omr.get("box", 8))
    min_gap = float(omr.get("min_gap", 25))

    for block in omr["blocks"]:
        start = int(block["from"])
        end = min(int(block["to"]), expected)
        columns = block["columns"]
        y0 = float(block["y0"])
        pitch = float(block["pitch"])
        offset = float(block.get("y_offset", 0))
        for order in range(start, end + 1):
            y = y0 + (order - start) * pitch + offset
            values = []
            for cx in columns:
                x = int(round(float(cx) * scale))
                yy = int(round(y * scale))
                patch = image[max(0, yy - box):yy + box, max(0, x - box):x + box]
                values.append(float(patch.mean()) if patch.size else 255.0)
            best = int(np.argmin(values))
            ranked = sorted(values)
            gap = ranked[1] - ranked[0] if len(ranked) > 1 else 0.0
            details[order] = {"values": [round(v, 1) for v in values], "gap": round(gap, 1)}
            if gap >= min_gap and best < len(letters):
                answers[order] = letters[best]

    return answers, details


# ── respuestas: visión (tareas para un modelo con imagen) ────────────────────

VISION_PROMPT = (
    "Eres un lector de plantillas de respuestas de exámenes náuticos. "
    "La imagen contiene una hoja de respuestas con burbujas o marcas. "
    "Devuelve SOLO un JSON válido con la forma "
    '{"answers":{"1":"a","2":"b",...},"notes":"..."}. '
    "Usa letras minúsculas a/b/c/d. Incluye solo las preguntas que veas marcadas. "
    "No inventes: si una marca no está clara, omítela y dilo en notes."
)


def make_vision_tasks(
    source_path: str,
    out_dir: str,
    config: dict[str, Any],
    expected: int,
    prefix: str = "vision",
) -> dict[str, Any]:
    """Genera recortes y un fichero de tareas para que un modelo con visión lea."""
    vision = config.get("vision", {}) or {}
    dpi = int(vision.get("dpi", 300))
    os.makedirs(os.path.join(out_dir, "vision"), exist_ok=True)

    if source_path.lower().endswith(".pdf"):
        workdir = tempfile.mkdtemp(prefix="examctl-vision-")
        pages = agent.render_pages(source_path, workdir, dpi)
        image_paths = [pages[k] for k in sorted(pages)]
        page_width = float(vision.get("page_width_pt", 595.2))
    else:
        image_paths = [source_path]
        page_width = float(vision.get("page_width_pt", 595.2))

    crops = vision.get("crops")
    tasks = []
    index = 0
    for image_path in image_paths:
        image = Image.open(image_path).convert("RGB")
        scale = image.width / page_width
        if crops:
            regions = crops
        else:
            regions = [{"from": 1, "to": expected, "box": [0, 0, page_width, image.height / scale]}]

        for region in regions:
            box = region.get("box")
            if box:
                x0, y0, x1, y1 = [int(round(v * scale)) for v in box]
                crop = image.crop((x0, y0, x1, y1))
            else:
                crop = image
            index += 1
            crop_path = os.path.join(out_dir, "vision", f"{prefix}-{index}.jpg")
            crop.save(crop_path, quality=92)
            tasks.append(
                {
                    "id": f"{prefix}-{index}",
                    "image": crop_path,
                    "from": int(region.get("from", 1)),
                    "to": int(region.get("to", expected)),
                    "expected": int(region.get("to", expected)) - int(region.get("from", 1)) + 1,
                    "prompt": VISION_PROMPT,
                }
            )

    payload = {"tasks": tasks, "expected_total": expected, "schema": {"answers": {"1": "a"}}}
    tasks_path = os.path.join(out_dir, "vision-tasks.json")
    with open(tasks_path, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2, ensure_ascii=False)
    return payload


def discover_links(url: str) -> list[dict[str, str]]:
    """Lista PDFs enlazados desde una página oficial (con fallback a lector)."""
    raw = ""
    try:
        raw = agent.http_get(url)
    except Exception:
        raw = ""

    if not raw or "captcha" in raw.lower() or "perfdrive" in raw.lower():
        try:
            raw = agent.http_get("https://r.jina.ai/" + url)
        except Exception as exc:
            raise PipelineError(f"No se pudo leer {url}: {exc}") from exc

    found: dict[str, dict[str, str]] = {}
    try:
        doc = lxml_html.fromstring(raw)
        for anchor in doc.xpath("//a[@href]"):
            href = urljoin(url, anchor.get("href"))
            text = " ".join(anchor.text_content().split())
            if ".pdf" in href.lower():
                found.setdefault(href, {"url": href, "text": text})
    except Exception:
        pass

    for match in re.finditer(r"https?://[^\s\)\"'<>]+\.pdf", raw, re.IGNORECASE):
        link = match.group(0).replace("&amp;", "&")
        found.setdefault(link, {"url": link, "text": ""})

    return sorted(found.values(), key=lambda item: item["url"])


def load_answers_json(path: str) -> dict[int, str]:
    with open(path, encoding="utf-8") as fh:
        data = json.load(fh)

    if isinstance(data, dict) and isinstance(data.get("answers"), dict):
        data = data["answers"]

    out: dict[int, str] = {}
    if isinstance(data, dict):
        for key, value in data.items():
            if isinstance(value, str) and value.lower() in LETTERS:
                out[int(key)] = value.lower()
    elif isinstance(data, list):
        for item in data:
            if isinstance(item, dict):
                order = item.get("question_order") or item.get("order")
                value = item.get("answer") or item.get("correct")
                if order and isinstance(value, str) and value.lower() in LETTERS:
                    out[int(order)] = value.lower()
    return out


# ── validación ───────────────────────────────────────────────────────────────

def validate_exam(
    exam: list[dict],
    expected: int,
    method: str,
    meta: dict[str, Any],
    allow_missing: bool = False,
) -> dict[str, Any]:
    issues: list[dict] = []
    answers = [q for q in exam if q.get("correct_index") is not None]

    if len(exam) != expected:
        issues.append(
            {
                "level": "warning",
                "question": None,
                "message": f"Se esperaban {expected} preguntas y hay {len(exam)}.",
            }
        )

    for q in exam:
        order = q["question_order"]
        if not (q.get("question_text") or "").strip():
            issues.append({"level": "error", "question": order, "message": "Enunciado vacío."})
        options = q.get("options") or []
        if len(options) < 2:
            issues.append({"level": "error", "question": order, "message": "Menos de 2 opciones."})
        if any(not str(opt).strip() for opt in options):
            issues.append({"level": "warning", "question": order, "message": "Alguna opción está vacía."})
        if q.get("correct_index") is None:
            # Falta de respuesta no es un error estructural: es revisión.
            issues.append(
                {"level": "warning", "question": order, "message": "Respuesta pendiente."}
            )
        elif not (0 <= q["correct_index"] < len(options)):
            issues.append({"level": "error", "question": order, "message": "correct_index fuera de rango."})

    orders = [q["question_order"] for q in exam]
    if len(set(orders)) != len(orders):
        issues.append({"level": "error", "question": None, "message": "Hay números de pregunta duplicados."})

    if answers:
        distribution = {letter: 0 for letter in LETTERS}
        for q in answers:
            if 0 <= q["correct_index"] < len(LETTERS):
                distribution[LETTERS[q["correct_index"]]] += 1
        if max(distribution.values()) == len(answers) and len(answers) > 10:
            issues.append(
                {
                    "level": "warning",
                    "question": None,
                    "message": f"Todas las respuestas son la misma letra: {distribution}.",
                }
            )

    errors = [i for i in issues if i["level"] == "error"]
    warnings = [i for i in issues if i["level"] == "warning"]
    status = "failed" if errors else ("review" if warnings or len(answers) < expected else "ready")

    return {
        "status": status,
        "method": method,
        "expected": expected,
        "questions": len(exam),
        "answers": len(answers),
        "errors": errors,
        "warnings": warnings,
        "issues": issues,
        "meta": meta,
    }


# ── paquete de salida ────────────────────────────────────────────────────────

def sql_slug(text: str) -> str:
    text = unicodedata.normalize("NFKD", text)
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = re.sub(r"[^A-Za-z0-9]+", "_", text).strip("_")
    return text or "exam"


def write_package(
    out_dir: str,
    exam: list[dict],
    meta: dict[str, Any],
    review: dict[str, Any],
    make_sql: bool = True,
) -> dict[str, Any]:
    os.makedirs(out_dir, exist_ok=True)
    exam_path = os.path.join(out_dir, "exam.json")
    meta_path = os.path.join(out_dir, "meta.json")
    review_path = os.path.join(out_dir, "review.json")

    with open(exam_path, "w", encoding="utf-8") as fh:
        json.dump(exam, fh, indent=2, ensure_ascii=False)
    with open(meta_path, "w", encoding="utf-8") as fh:
        json.dump(meta, fh, indent=2, ensure_ascii=False)
    with open(review_path, "w", encoding="utf-8") as fh:
        json.dump(review, fh, indent=2, ensure_ascii=False)

    paths = {"exam": exam_path, "meta": meta_path, "review": review_path}
    node = shutil.which("node")
    if not make_sql:
        review.setdefault("warnings", []).append(
            {
                "level": "warning",
                "question": None,
                "message": "SQL no generado: el examen no está en estado ready.",
            }
        )
        with open(review_path, "w", encoding="utf-8") as fh:
            json.dump(review, fh, indent=2, ensure_ascii=False)
        return paths
    if not node:
        review.setdefault("warnings", []).append(
            {"level": "warning", "question": None, "message": "Node no disponible: SQL no generado."}
        )
        with open(review_path, "w", encoding="utf-8") as fh:
            json.dump(review, fh, indent=2, ensure_ascii=False)
        return paths

    insert = subprocess.run(
        [node, os.path.join(HERE, "make-sql.mjs"), exam_path, meta_path, out_dir],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if insert.returncode == 0:
        paths["sql"] = insert.stdout.strip().splitlines()[-1] if insert.stdout.strip() else None
    else:
        review.setdefault("warnings", []).append(
            {"level": "warning", "question": None, "message": f"SQL insert falló: {insert.stderr[-300:]}"}
        )

    update_path = os.path.join(out_dir, f"{sql_slug(meta['title'])}_update.sql")
    update = subprocess.run(
        [node, os.path.join(HERE, "make-update-sql.mjs"), exam_path, meta_path, update_path],
        cwd=ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    if update.returncode == 0:
        paths["update_sql"] = update_path
    else:
        review.setdefault("warnings", []).append(
            {"level": "warning", "question": None, "message": f"SQL update falló: {update.stderr[-300:]}"}
        )

    with open(review_path, "w", encoding="utf-8") as fh:
        json.dump(review, fh, indent=2, ensure_ascii=False)
    return paths
