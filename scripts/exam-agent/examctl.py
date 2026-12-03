#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
examctl.py — CLI del pipeline universal de exámenes náuticos.

Ejemplos:
  python examctl.py detect --questions Q.pdf --answers SOL.pdf --license PER --region Andalucía
  python examctl.py ingest --questions Q.pdf --answers SOL.pdf \
      --region Andalucía --year 2026 --month Marzo --license PER --model A
  python examctl.py batch --manifest exams.json --out data/imports --resume
  python examctl.py apply-vision --package data/imports/andalucia-2026-03 --answers-json vision.json
"""

from __future__ import annotations

import argparse
import json
import os
import re
import shutil
import sys
import threading
import traceback
from concurrent.futures import ThreadPoolExecutor, as_completed

import agent

from examlib import (
    EXAM_SIZES,
    LETTERS,
    PipelineError,
    extract_omr_answers,
    extract_color_answers,
    extract_string_answers,
    extract_questions,
    extract_table_answers,
    extract_underline_answers,
    discover_links,
    get_community,
    load_answers_json,
    load_communities,
    log,
    make_vision_tasks,
    normalize_questions,
    sha256,
    validate_exam,
    write_package,
)

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass


def build_meta(entry: dict, community: dict, question_pdf: str) -> dict:
    license_type = entry.get("license", "PER")
    region = entry.get("region") or community.get("region")
    year = int(entry["year"])
    month = (entry.get("month") or "").capitalize() or None
    model = entry.get("model")

    title = entry.get("title")
    if not title:
        title = f"{license_type} - {region} - "
        if month:
            title += f"{month} "
        title += str(year)
        if model:
            title += f" - Modelo {model}"

    return {
        "title": title,
        "region": region,
        "year": year,
        "month": month,
        "license_type": license_type,
        "pdf_url": entry.get("pdf_url", ""),
        "source_url": entry.get("source_url") or community.get("hub") or "",
        "local_file": os.path.abspath(question_pdf),
        "sha256": sha256(question_pdf),
        "generated_by": "examctl",
        "community_status": community.get("status", "unknown"),
        "answer_format": entry.get("answer_format") or community.get("answer_format") or "auto",
    }


def resolve_answers(
    entry: dict,
    community: dict,
    qinfo: dict,
    expected: int,
    out_dir: str,
) -> tuple[dict[int, str], str, dict, dict | None]:
    """Devuelve (respuestas, método, detalles, tareas_vision)."""
    source = entry.get("answers")
    fmt = (entry.get("answer_format") or community.get("answer_format") or "auto").lower()

    if source and str(source).lower().endswith(".json"):
        return load_answers_json(source), "json", {}, None

    if fmt == "manual":
        return {}, "manual", {}, None

    if fmt == "table" and source:
        return (
            extract_table_answers(
                source, expected, entry.get("license"), entry.get("test_code")
            ),
            "table",
            {},
            None,
        )

    if fmt == "underline":
        answers, details = extract_underline_answers(qinfo["questions"], qinfo["pages"], qinfo["ocr"])
        return answers, "underline", details, None

    if fmt == "omr":
        if not source:
            raise PipelineError("answer_format=omr requiere --answers con la hoja.")
        answers, details = extract_omr_answers(source, community.get("omr", {}), expected)
        return answers, "omr", details, None

    if fmt == "color":
        color_source = source or entry["questions"]
        answers, details = extract_color_answers(color_source, expected)
        return answers, "color", details, None

    if fmt == "string":
        if not source:
            raise PipelineError("answer_format=string requiere --answers con la clave.")
        answers = extract_string_answers(
            source, expected, entry.get("license"), entry.get("test_code")
        )
        return answers, "string", {}, None

    if fmt == "vision":
        tasks = make_vision_tasks(source, out_dir, community, expected, prefix=entry.get("id", "exam"))
        return {}, "vision", {}, tasks

    # ── auto ────────────────────────────────────────────────────────────────
    # 1) Plantilla de texto en un PDF de respuestas.
    if source and str(source).lower().endswith(".pdf"):
        table = extract_table_answers(
            source, expected, entry.get("license"), entry.get("test_code")
        )
        if len(table) >= max(1, int(expected * 0.8)):
            return table, "table", {}, None
        string = extract_string_answers(
            source, expected, entry.get("license"), entry.get("test_code")
        )
        if len(string) >= max(1, int(expected * 0.8)):
            return string, "string", {}, None

    # 2) Subrayado en el propio PDF de preguntas.
    if not source or os.path.abspath(str(source)) == os.path.abspath(entry["questions"]):
        answers, details = extract_underline_answers(qinfo["questions"], qinfo["pages"], qinfo["ocr"])
        if len(answers) >= max(1, int(expected * 0.8)):
            return answers, "underline", details, None

    # 3) OMR configurado para la comunidad.
    if source and community.get("omr"):
        try:
            answers, details = extract_omr_answers(source, community["omr"], expected)
            if len(answers) >= max(1, int(expected * 0.8)):
                return answers, "omr", details, None
        except Exception:
            pass

    # 4) Visión como último recurso.
    if source:
        tasks = make_vision_tasks(source, out_dir, community, expected, prefix=entry.get("id", "exam"))
        return {}, "vision", {}, tasks

    return {}, "manual", {}, None


def build_exam(
    questions: list[dict],
    answers: dict[int, str],
    license_type: str,
) -> list[dict]:
    exam = []
    for q in questions:
        letter = answers.get(q["question_order"])
        options = q.get("options") or []
        correct = None
        if letter and letter in LETTERS:
            index = LETTERS.index(letter)
            if index < len(options):
                correct = index
        exam.append(
            {
                "question_order": q["question_order"],
                "question_text": q["question_text"],
                "options": options,
                "correct_index": correct,
                "module": q.get("module"),
                "explanation": None,
                "image_url": None,
                "license_type": license_type,
            }
        )
    return exam


def materialize_source(source: str | None, out_dir: str, filename: str) -> str | None:
    """Descarga una URL a la carpeta del examen; deja las rutas locales igual."""
    if not source:
        return source
    if not re.match(r"^https?://", str(source), re.IGNORECASE):
        return source
    os.makedirs(out_dir, exist_ok=True)
    destination = os.path.join(out_dir, filename)
    try:
        agent.download_pdf(source, destination)
    except Exception as exc:
        raise PipelineError(f"No se pudo descargar {source}: {exc}") from exc
    return destination


def ingest(entry: dict, out_root: str, communities_file: str | None = None) -> dict:
    region = entry.get("region")
    if not region:
        raise PipelineError("Falta --region.")
    if not entry.get("year"):
        raise PipelineError("Falta --year.")
    if not entry.get("questions"):
        raise PipelineError("Falta --questions.")

    license_type = entry.get("license", "PER")
    expected = int(entry.get("expected_questions") or EXAM_SIZES.get(license_type, 45))
    community = get_community(region, communities_file)

    exam_id = entry.get("id") or "-".join(
        part
        for part in [
            region,
            str(entry.get("year")),
            entry.get("month") or "",
            license_type,
            entry.get("model") or "",
        ]
        if part
    )
    exam_id = "".join(c if c.isalnum() or c in "-_" else "-" for c in exam_id).strip("-").lower()
    out_dir = os.path.join(out_root, exam_id)
    os.makedirs(out_dir, exist_ok=True)

    local_entry = dict(entry)
    local_entry["questions"] = materialize_source(entry["questions"], out_dir, "questions.pdf")
    if not os.path.exists(local_entry["questions"]):
        raise PipelineError(f"No existe el PDF de preguntas: {local_entry['questions']}")
    if entry.get("answers"):
        answer_name = (
            "answers.json"
            if str(entry["answers"]).lower().split("?")[0].endswith(".json")
            else "answers.pdf"
        )
        local_entry["answers"] = materialize_source(entry["answers"], out_dir, answer_name)

    log(f"\n▶ {exam_id}")
    log(f"  Comunidad: {community.get('region', region)} ({community.get('status', '?')})")

    qinfo = None
    try:
        log("  Extrayendo preguntas…")
        qinfo = extract_questions(
            local_entry["questions"],
            license_type,
            local_entry.get("ocr_lang", "spa"),
            columns=str(local_entry.get("question_columns") or community.get("question_columns", "auto")),
            test_code=local_entry.get("test_code"),
            expected_override=expected,
            ocr_psm=str(local_entry.get("ocr_psm", "6")),
        )
        questions = normalize_questions(qinfo["questions"])
        log(f"  Preguntas: {len(questions)} (esperadas {expected}) | OCR: {qinfo['ocr']}")

        log("  Resolviendo respuestas…")
        if local_entry.get("questions_only"):
            answers, method, details, vision = {}, "questions", {}, None
            log("  Modo solo preguntas: respuestas pendientes.")
        else:
            answers, method, details, vision = resolve_answers(local_entry, community, qinfo, expected, out_dir)
            log(f"  Método: {method} | Respuestas: {len(answers)}")

        meta = build_meta(local_entry, community, local_entry["questions"])
        exam = build_exam(questions, answers, license_type)
        review = validate_exam(exam, expected, method, meta, allow_missing=method in ("vision", "manual", "questions"))
        if method == "questions" and not review["errors"]:
            review["status"] = "questions"
            review.setdefault("warnings", []).append(
                {
                    "level": "warning",
                    "question": None,
                    "message": "Solo preguntas: faltan las respuestas. Usa apply-vision/answers JSON cuando estén.",
                }
            )
        review["ocr"] = qinfo["ocr"]
        review["ocr_confidence"] = qinfo["ocr_conf"]
        review["answer_details"] = details
        if vision:
            review["vision_tasks"] = os.path.join(out_dir, "vision-tasks.json")
            review["vision_task_count"] = len(vision.get("tasks", []))
        if method == "vision":
            review["status"] = "review"
            review.setdefault("warnings", []).append(
                {
                    "level": "warning",
                    "question": None,
                    "message": "Respuestas pendientes de lectura por visión: usa apply-vision.",
                }
            )

        paths = write_package(
            out_dir, exam, meta, review, make_sql=review["status"] == "ready"
        )
        log(f"  Estado: {review['status']} | {review['answers']}/{expected} respuestas")
        return {
            "id": exam_id,
            "status": review["status"],
            "method": method,
            "questions": len(exam),
            "answers": review["answers"],
            "expected": expected,
            "out_dir": out_dir,
            "paths": paths,
            "errors": review["errors"],
            "warnings": review["warnings"],
        }
    finally:
        if qinfo and os.path.isdir(qinfo.get("workdir", "")):
            shutil.rmtree(qinfo["workdir"], ignore_errors=True)


def cmd_import_json(args: argparse.Namespace) -> int:
    with open(args.json, encoding="utf-8") as fh:
        data = json.load(fh)

    if isinstance(data, dict) and "questions" in data:
        raw_questions = data.get("questions") or []
        meta_in = data.get("exam") or data.get("meta") or {}
    else:
        raw_questions = data
        meta_in = {}

    if not raw_questions:
        raise PipelineError("El JSON no contiene preguntas.")

    license_type = args.license or meta_in.get("license_type") or "PER"
    region = args.region or meta_in.get("region")
    year = args.year or meta_in.get("year")
    month = args.month or meta_in.get("month")
    if not region or not year:
        raise PipelineError("Faltan region/year (en el JSON o por parámetros).")

    title = args.title or meta_in.get("title") or (
        f"{license_type} - {region} - {f'{month} ' if month else ''}{year}"
    )
    exam_id = args.id or re.sub(r"[^a-z0-9]+", "-", title.lower()).strip("-")
    out_dir = os.path.join(args.out, exam_id)

    exam = []
    for index, item in enumerate(raw_questions, 1):
        order = int(item.get("question_order") or index)
        correct = item.get("correct_index")
        if isinstance(correct, str) and correct.lower() in LETTERS:
            correct = LETTERS.index(correct.lower())
        if correct is not None and not isinstance(correct, int):
            correct = None
        exam.append(
            {
                "question_order": order,
                "question_text": item.get("question_text") or item.get("question") or "",
                "options": item.get("options") or [],
                "correct_index": correct,
                "module": item.get("module"),
                "explanation": item.get("explanation"),
                "image_url": item.get("image_url"),
                "license_type": item.get("license_type") or license_type,
            }
        )

    expected = int(
        args.expected
        or meta_in.get("expected_questions")
        or len(exam)
    )
    meta = {
        "title": title,
        "region": region,
        "year": int(year),
        "month": month,
        "license_type": license_type,
        "pdf_url": args.pdf_url or meta_in.get("pdf_url") or "",
        "source_url": args.source_url or meta_in.get("source_url") or "",
        "local_file": "",
        "sha256": "",
        "generated_by": "examctl-import-json",
    }
    review = validate_exam(exam, expected, "json", meta, allow_missing=True)
    paths = write_package(out_dir, exam, meta, review, make_sql=review["status"] == "ready")
    log(f"Estado: {review['status']} | {review['answers']}/{expected}")
    log(json.dumps({"id": exam_id, "out_dir": out_dir, "paths": paths}, indent=2, ensure_ascii=False))
    return 0 if review["status"] in ("ready", "review") else 1


def cmd_doctor(args: argparse.Namespace) -> int:
    ok = True
    for executable in ("pdftohtml", "pdftoppm", "pdftotext", "tesseract", "node"):
        path = shutil.which(executable)
        if path:
            log(f"[OK]   {executable}: {path}")
        else:
            log(f"[FAIL] {executable}: no encontrado")
            ok = False
    for module in ("numpy", "PIL", "lxml"):
        try:
            __import__(module)
            log(f"[OK]   python:{module}")
        except Exception as exc:
            log(f"[FAIL] python:{module}: {exc}")
            ok = False
    try:
        data = load_communities(args.communities)
        log(f"[OK]   communities.json: {len(data['communities'])} comunidades")
    except Exception as exc:
        log(f"[FAIL] communities.json: {exc}")
        ok = False
    try:
        os.makedirs(args.dir, exist_ok=True)
        probe = os.path.join(args.dir, ".write-test")
        with open(probe, "w", encoding="utf-8") as fh:
            fh.write("ok")
        os.remove(probe)
        log(f"[OK]   escritura: {os.path.abspath(args.dir)}")
    except Exception as exc:
        log(f"[FAIL] escritura: {exc}")
        ok = False
    log("\nDoctor: " + ("todo correcto" if ok else "hay fallos"))
    return 0 if ok else 1


def cmd_ingest(args: argparse.Namespace) -> int:
    entry = {
        "id": args.id,
        "questions": args.questions,
        "answers": args.answers,
        "region": args.region,
        "year": args.year,
        "month": args.month,
        "license": args.license,
        "model": args.model,
        "title": args.title,
        "pdf_url": args.pdf_url,
        "source_url": args.source_url,
        "answer_format": args.answer_format,
        "ocr_lang": args.ocr_lang,
        "question_columns": args.question_columns,
        "test_code": args.test_code,
        "questions_only": args.questions_only,
        "expected_questions": args.expected,
        "ocr_psm": args.ocr_psm,
    }
    result = ingest(entry, args.out, args.communities)
    log(json.dumps(result, indent=2, ensure_ascii=False))
    return 0 if result["status"] in ("ready", "review") else 1


def cmd_detect(args: argparse.Namespace) -> int:
    qinfo = None
    try:
        qinfo = extract_questions(args.questions, args.license, args.ocr_lang, expected_override=args.expected)
        questions = normalize_questions(qinfo["questions"])
        expected = args.expected or EXAM_SIZES.get(args.license, 45)
        log(f"Preguntas: {len(questions)}/{expected} | OCR: {qinfo['ocr']} | columnas: {qinfo['columns']} | chars: {qinfo['text_chars']}")
        community = get_community(args.region, args.communities)

        if args.answers:
            if args.answers.lower().endswith(".json"):
                answers = load_answers_json(args.answers)
                log(f"JSON: {len(answers)} respuestas")
            else:
                table = extract_table_answers(
                    args.answers, expected, args.license, args.test_code
                )
                log(f"Tabla: {len(table)} respuestas")
                answers, details = extract_underline_answers(questions, qinfo["pages"], qinfo["ocr"])
                log(f"Subrayado: {len(answers)} respuestas")
                if community.get("omr"):
                    try:
                        omr, _ = extract_omr_answers(args.answers, community["omr"], expected)
                        log(f"OMR: {len(omr)} respuestas")
                    except Exception as exc:
                        log(f"OMR: no aplicable ({exc})")
        return 0
    finally:
        if qinfo and os.path.isdir(qinfo.get("workdir", "")):
            shutil.rmtree(qinfo["workdir"], ignore_errors=True)


def pair_key(name: str) -> str:
    """Clave normalizada para emparejar cuestionario y plantilla."""
    text = os.path.splitext(os.path.basename(name))[0].lower()
    text = re.sub(r"[^a-z0-9]+", " ", text)
    text = re.sub(
        r"\b(sol|solucion|soluciones|plantilla|plantillas|respuesta|respuestas|"
        r"clave|ocr|cuestionario|enunciado|enunciados|examen|examenes)\b",
        " ",
        text,
    )
    text = re.sub(r"\bc\b", " ", text)
    tokens = text.split()
    while tokens and tokens[-1].isdigit() and len(tokens[-1]) == 1:
        tokens.pop()
    return " ".join(tokens)


def cmd_manifest(args: argparse.Namespace) -> int:
    if not os.path.isdir(args.dir):
        raise PipelineError(f"No existe el directorio: {args.dir}")
    files = sorted(
        os.path.join(args.dir, name)
        for name in os.listdir(args.dir)
        if name.lower().endswith(".pdf")
    )
    answer_re = re.compile(
        r"(sol|plantilla|respuesta|clave|ocr)", re.IGNORECASE
    )
    answers = [path for path in files if answer_re.search(os.path.basename(path))]
    questions = [path for path in files if path not in answers]

    entries = []
    for question in questions:
        key = pair_key(question)
        candidates = [
            answer for answer in answers if pair_key(answer).startswith(key) or key.startswith(pair_key(answer))
        ]
        candidates.sort(key=lambda path: abs(len(pair_key(path)) - len(key)))
        answer = candidates[0] if candidates else None
        if answer is None and not args.include_unpaired:
            continue
        if args.questions_only:
            answer = None
        entry = {
            "id": re.sub(r"[^a-z0-9]+", "-", pair_key(question)).strip("-") or "exam",
            "questions": question,
            "answers": answer,
            "region": args.region,
            "year": args.year,
            "month": args.month,
            "license": args.license,
        }
        if args.questions_only:
            entry["questions_only"] = True
        entries.append(entry)

    payload = {"exams": entries}
    with open(args.out, "w", encoding="utf-8") as fh:
        json.dump(payload, fh, indent=2, ensure_ascii=False)
    log(f"Manifiesto: {args.out} ({len(entries)} exámenes)")
    return 0


def cmd_batch(args: argparse.Namespace) -> int:
    with open(args.manifest, encoding="utf-8") as fh:
        manifest = json.load(fh)
    entries = manifest.get("exams", manifest if isinstance(manifest, list) else [])
    os.makedirs(args.out, exist_ok=True)

    if args.dry_run:
        errors = 0
        for index, entry in enumerate(entries, 1):
            exam_id = entry.get("id") or f"entrada-{index}"
            problems = []
            if not entry.get("region"):
                problems.append("sin region")
            if not entry.get("year"):
                problems.append("sin year")
            for field in ("questions", "answers"):
                source = entry.get(field)
                if not source:
                    if field == "questions":
                        problems.append("sin questions")
                    continue
                if not re.match(r"^https?://", str(source), re.IGNORECASE) and not os.path.exists(source):
                    problems.append(f"{field} no existe")
            if problems:
                errors += 1
                log(f"✗ {exam_id}: {', '.join(problems)}")
            else:
                log(f"✓ {exam_id}")
        log(f"\nDry-run: {len(entries)} entradas | errores: {errors}")
        return 0 if errors == 0 else 1

    state_path = os.path.join(args.out, "batch-state.json")
    state = {}
    if args.resume and os.path.exists(state_path):
        with open(state_path, encoding="utf-8") as fh:
            state = json.load(fh)

    summary = []
    lock = threading.Lock()

    def process(entry: dict) -> dict:
        exam_id = entry.get("id") or entry.get("questions")
        if args.resume and state.get(exam_id, {}).get("status") == "ready":
            log(f"⏭  {exam_id} ya está ready")
            return state[exam_id]
        try:
            return ingest(entry, args.out, args.communities)
        except Exception as exc:
            log(f"✗ {exam_id}: {exc}")
            traceback.print_exc()
            return {"id": exam_id, "status": "failed", "error": str(exc)}

    def record(result: dict) -> None:
        exam_id = result.get("id") or result.get("questions") or "unknown"
        with lock:
            state[exam_id] = result
            summary.append(result)
            with open(state_path, "w", encoding="utf-8") as fh:
                json.dump(state, fh, indent=2, ensure_ascii=False)

    if args.workers > 1:
        with ThreadPoolExecutor(max_workers=args.workers) as executor:
            futures = [executor.submit(process, entry) for entry in entries]
            for future in as_completed(futures):
                record(future.result())
    else:
        for entry in entries:
            record(process(entry))

    summary_path = os.path.join(args.out, "batch-summary.json")
    with open(summary_path, "w", encoding="utf-8") as fh:
        json.dump(summary, fh, indent=2, ensure_ascii=False)

    counts = {}
    for result in summary:
        counts[result.get("status", "?")] = counts.get(result.get("status", "?"), 0) + 1
    log(f"\nResumen: {counts} | {summary_path}")
    return 0


def cmd_sqlcheck(args: argparse.Namespace) -> int:
    if not os.path.isdir(args.dir):
        raise PipelineError(f"No existe el directorio: {args.dir}")
    checked = 0
    failures = []
    for name in sorted(os.listdir(args.dir)):
        package = os.path.join(args.dir, name)
        review_path = os.path.join(package, "review.json")
        if not os.path.isfile(review_path):
            continue
        with open(review_path, encoding="utf-8") as fh:
            review = json.load(fh)
        if review.get("status") != "ready":
            continue
        expected = int(review.get("questions") or 0)
        sqls = sorted(
            os.path.join(package, f)
            for f in os.listdir(package)
            if f.lower().endswith(".sql")
        )
        if not sqls:
            failures.append((name, "sin SQL"))
            continue
        for sql_path in sqls:
            with open(sql_path, encoding="utf-8") as fh:
                text = fh.read()
            is_update = sql_path.lower().endswith("_update.sql")
            if is_update:
                rows = len(re.findall(r"^    \(\d+,", text, re.M))
                checks = (
                    "UPDATE questions" in text
                    and "INSERT INTO questions" in text
                    and "DELETE FROM questions" in text
                )
                expected_rows = expected * 2
            else:
                rows = len(re.findall(r"^    \('", text, re.M))
                checks = "ON CONFLICT" in text and "WHERE NOT EXISTS" in text
                expected_rows = expected
            checked += 1
            if rows != expected_rows or not checks:
                failures.append(
                    (
                        f"{name}/{os.path.basename(sql_path)}",
                        f"filas {rows} (esperadas {expected_rows}), checks={checks}",
                    )
                )
    if failures:
        for name, reason in failures:
            log(f"✗ {name}: {reason}")
        log(f"\nSQL revisados: {checked} | fallos: {len(failures)}")
        return 1
    log(f"SQL revisados: {checked} | sin fallos")
    return 0


def cmd_reviews(args: argparse.Namespace) -> int:
    if not os.path.isdir(args.dir):
        raise PipelineError(f"No existe el directorio: {args.dir}")
    rows = []
    for name in sorted(os.listdir(args.dir)):
        package = os.path.join(args.dir, name)
        review_path = os.path.join(package, "review.json")
        if not os.path.isfile(review_path):
            continue
        with open(review_path, encoding="utf-8") as fh:
            review = json.load(fh)
        if args.status and review.get("status") != args.status:
            continue
        rows.append(
            {
                "id": name,
                "status": review.get("status"),
                "method": review.get("method"),
                "answers": review.get("answers"),
                "expected": review.get("expected"),
                "vision_tasks": review.get("vision_task_count", 0),
                "errors": len(review.get("errors", [])),
                "warnings": len(review.get("warnings", [])),
                "package": package,
            }
        )

    if args.json:
        log(json.dumps(rows, indent=2, ensure_ascii=False))
        return 0

    if not rows:
        log("No hay paquetes que coincidan.")
        return 0
    for row in rows:
        log(
            f"{row['id']:32} {row['status']:7} {row['method']:9} "
            f"{row['answers']}/{row['expected']} resp. "
            f"visión:{row['vision_tasks']} err:{row['errors']} warn:{row['warnings']}"
        )
    counts = {}
    for row in rows:
        counts[row["status"]] = counts.get(row["status"], 0) + 1
    log(f"\nTotal: {len(rows)} | {counts}")
    return 0


def cmd_discover(args: argparse.Namespace) -> int:
    links = discover_links(args.url)
    if args.json:
        log(json.dumps(links, indent=2, ensure_ascii=False))
        return 0
    if not links:
        log("No se han encontrado PDFs.")
        return 1
    for index, link in enumerate(links, 1):
        label = f" — {link['text']}" if link.get("text") else ""
        log(f"{index:3}. {link['url']}{label}")
    log(f"\nTotal: {len(links)} PDFs")
    return 0


def cmd_communities(args: argparse.Namespace) -> int:
    data = load_communities(args.communities)
    counts = {}
    for name, cfg in sorted(data["communities"].items()):
        status = cfg.get("status", "pending")
        counts[status] = counts.get(status, 0) + 1
        hub = cfg.get("hub") or "-"
        log(f"{name:24} {status:10} {cfg.get('answer_format', 'auto'):9} {hub}")
    log(f"\nTotal: {len(data['communities'])} | {counts}")
    return 0


def cmd_apply_answers(args: argparse.Namespace) -> int:
    package = args.package
    exam_path = os.path.join(package, "exam.json")
    meta_path = os.path.join(package, "meta.json")
    for path in (exam_path, meta_path):
        if not os.path.exists(path):
            raise PipelineError(f"Falta {path}")

    with open(exam_path, encoding="utf-8") as fh:
        exam = json.load(fh)
    with open(meta_path, encoding="utf-8") as fh:
        meta = json.load(fh)
    answers = load_answers_json(args.answers_json)
    expected = EXAM_SIZES.get(meta.get("license_type"), len(exam))
    method = "json" if args.command == "apply-answers" else "vision"

    for q in exam:
        letter = answers.get(q["question_order"])
        if letter and letter in LETTERS:
            index = LETTERS.index(letter)
            if index < len(q.get("options") or []):
                q["correct_index"] = index

    review = validate_exam(exam, expected, method, meta, allow_missing=True)
    write_package(package, exam, meta, review, make_sql=review["status"] == "ready")
    log(f"Estado: {review['status']} | {review['answers']}/{expected}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(description="Pipeline universal de exámenes náuticos")
    sub = parser.add_subparsers(dest="command", required=True)

    def common(p):
        p.add_argument("--communities", help="Ruta a communities.json")
        p.add_argument("--ocr-lang", default="spa")
        p.add_argument("--ocr-psm", default="6", help="Segmentación de Tesseract (6, 4, 11…)")

    p = sub.add_parser("import-json", help="Importa un examen ya estructurado en JSON")
    p.add_argument("--json", required=True)
    p.add_argument("--out", default="data/imports")
    p.add_argument("--id")
    p.add_argument("--title")
    p.add_argument("--region")
    p.add_argument("--year", type=int)
    p.add_argument("--month")
    p.add_argument("--license", choices=list(EXAM_SIZES))
    p.add_argument("--expected", type=int)
    p.add_argument("--pdf-url", default="")
    p.add_argument("--source-url")
    p.set_defaults(func=cmd_import_json)

    p = sub.add_parser("doctor", help="Comprueba dependencias y permisos")
    p.add_argument("--communities", help="Ruta a communities.json")
    p.add_argument("--dir", default="data/imports")
    p.set_defaults(func=cmd_doctor)

    p = sub.add_parser("ingest", help="Procesa un examen completo")
    p.add_argument("--questions", required=True)
    p.add_argument("--answers")
    p.add_argument("--region", required=True)
    p.add_argument("--year", type=int, required=True)
    p.add_argument("--month")
    p.add_argument("--license", default="PER", choices=list(EXAM_SIZES))
    p.add_argument("--model")
    p.add_argument("--title")
    p.add_argument("--pdf-url", default="")
    p.add_argument("--source-url")
    p.add_argument("--answer-format", default="auto", choices=["auto", "table", "string", "underline", "color", "omr", "vision", "manual", "json"])
    p.add_argument("--question-columns", default="auto", choices=["auto", "1", "2"])
    p.add_argument("--test-code", help="Código de test para plantillas DGMM (01, 02…)")
    p.add_argument("--questions-only", action="store_true", help="Importa solo preguntas; respuestas pendientes")
    p.add_argument("--expected", type=int, help="Número de preguntas si no es el estándar (p. ej. 18)")
    p.add_argument("--id")
    p.add_argument("--out", default="data/imports")
    common(p)
    p.set_defaults(func=cmd_ingest)

    p = sub.add_parser("detect", help="Detecta formatos sin escribir nada")
    p.add_argument("--questions", required=True)
    p.add_argument("--answers")
    p.add_argument("--region", default="")
    p.add_argument("--license", default="PER", choices=list(EXAM_SIZES))
    p.add_argument("--test-code")
    p.add_argument("--expected", type=int)
    common(p)
    p.set_defaults(func=cmd_detect)

    p = sub.add_parser("manifest", help="Genera un manifiesto emparejando PDFs de una carpeta")
    p.add_argument("--dir", required=True)
    p.add_argument("--out", default="manifest.json")
    p.add_argument("--region", required=True)
    p.add_argument("--year", type=int, required=True)
    p.add_argument("--month")
    p.add_argument("--license", default="PER", choices=list(EXAM_SIZES))
    p.add_argument("--include-unpaired", action="store_true")
    p.add_argument("--questions-only", action="store_true")
    p.set_defaults(func=cmd_manifest)

    p = sub.add_parser("batch", help="Procesa un manifiesto de exámenes")
    p.add_argument("--manifest", required=True)
    p.add_argument("--out", default="data/imports")
    p.add_argument("--resume", action="store_true")
    p.add_argument("--dry-run", action="store_true", help="Valida el manifiesto sin procesar")
    p.add_argument("--workers", type=int, default=1, help="Exámenes en paralelo")
    common(p)
    p.set_defaults(func=cmd_batch)

    p = sub.add_parser("reviews", help="Lista la cola de revisión")
    p.add_argument("--dir", default="data/imports")
    p.add_argument("--status")
    p.add_argument("--json", action="store_true")
    p.set_defaults(func=cmd_reviews)

    p = sub.add_parser("sqlcheck", help="Valida el SQL idempotente de los paquetes ready")
    p.add_argument("--dir", default="data/imports")
    p.set_defaults(func=cmd_sqlcheck)

    p = sub.add_parser("discover", help="Lista PDFs de una página oficial")
    p.add_argument("--url", required=True)
    p.add_argument("--json", action="store_true")
    p.set_defaults(func=cmd_discover)

    p = sub.add_parser("communities", help="Lista el estado de las comunidades")
    p.add_argument("--communities", help="Ruta a communities.json")
    p.set_defaults(func=cmd_communities)

    for name in ("apply-answers", "apply-vision"):
        p = sub.add_parser(name, help="Inyecta respuestas en un paquete")
        p.add_argument("--package", required=True)
        p.add_argument("--answers-json", required=True)
        p.set_defaults(func=cmd_apply_answers)

    return parser


def main() -> int:
    parser = build_parser()
    args = parser.parse_args()
    try:
        return args.func(args)
    except PipelineError as exc:
        log(f"✗ {exc}")
        return 2
    except Exception:
        traceback.print_exc()
        return 3


if __name__ == "__main__":
    raise SystemExit(main())
