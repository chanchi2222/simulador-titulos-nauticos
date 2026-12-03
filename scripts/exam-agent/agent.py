#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Exam Agent — prototipo de importación de exámenes náuticos oficiales.

Flujo:
  1. Descarga (o recibe) el PDF oficial.
  2. Extrae preguntas y opciones (texto vectorial o OCR si es escaneado).
  3. Detecta la respuesta subrayada de cada pregunta sobre la página renderizada.
  4. Valida estructura, número de preguntas y respuestas.
  5. Genera exam.json, report.json y el SQL con el esquema real de Supabase.
  6. Opcionalmente compara con un examen ya existente en la BD (auditoría).
  7. Opcionalmente sube el PDF al bucket e inserta el examen (solo si todo es válido).

Uso:
  python scripts/exam-agent/agent.py --file examen.pdf --region Murcia --year 2026 --month Junio --license PER
  python scripts/exam-agent/agent.py --url "https://..." --region Murcia --year 2026 --month Junio --license PER
  python scripts/exam-agent/agent.py --file examen.pdf ... --db-exam-id 790
  python scripts/exam-agent/agent.py --discover "https://www.carm.es/web/pagina?IDCONTENIDO=75823&IDTIPO=100"

Requisitos: poppler (pdftohtml, pdftoppm), tesseract + spa (solo escaneados),
numpy, Pillow y Node.js (para generar el SQL).
"""

import argparse
import difflib
import hashlib
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

try:
    import numpy as np
    from PIL import Image
except ImportError as exc:  # pragma: no cover
    sys.exit(f"Faltan dependencias de Python (numpy/Pillow): {exc}")

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass

LICENSE_COUNT = {"PER": 45, "PNB": 27, "PY": 40, "CY": 40}

SKIP = re.compile(
    r"^(P\.E\.R\.|PATRÓN DE EMBARCACIONES|Región de Murcia|Consejería|Dirección General|"
    r"Plaza|http://|https://|El examen consta|Para obtener|\(general|Nº PREGUNTA|"
    r"EXAMEN TIPO|ESPACIO PARA OPERACIONES|Unidad teórica|- Contestar|- Tiempo de realización|"
    r"MINISTERIO|SECRETARÍA DE ESTADO|SUBDIRECCIÓN|ÁREA FUNCIONAL|GOBIERNO DE|"
    r"\d+/\d+\s*$)",
    re.IGNORECASE,
)
QUESTION_RE = re.compile(r"^\s*(\d{1,2})\s*[.\-)]\s*(.*)$")
OPTION_RE = re.compile(r"^\s*([a-dA-D])\s*[.\-)\]]\s*(.*)$")
HEADING_RE = re.compile(r"^\s*Unidad\s+te[oó]rica\s+\d*\s*:?\s*(.+)$", re.IGNORECASE)

MODULE_KEYS = {
    "NOMENCLATURANAUTICA": "Nomenclatura náutica",
    "ELEMENTOSDEAMARREYFONDEO": "Elementos de amarre y fondeo",
    "SEGURIDAD": "Seguridad",
    "LEGISLACION": "Legislación",
    "BALIZAMIENTO": "Balizamiento",
    "REGLAMENTO(RIPA)": "Reglamento (RIPA)",
    "REGLAMENTORIPA": "Reglamento (RIPA)",
    "MANIOBRA": "Maniobra",
    "EMERGENCIASENELMAR": "Emergencias en el mar",
    "METEOROLOGIA": "Meteorología",
    "TEORIADELANAVEGACION": "Teoría de la navegación",
    "CARTADENAVEGACION": "Carta de navegación",
    "NAVEGACIONCARTANAUTICA": "Carta de navegación",
    "CARTANAUTICA": "Carta de navegación",
}

PER_RANGES = [
    (1, 4, "Nomenclatura náutica"),
    (5, 6, "Elementos de amarre y fondeo"),
    (7, 10, "Seguridad"),
    (11, 12, "Legislación"),
    (13, 17, "Balizamiento"),
    (18, 27, "Reglamento (RIPA)"),
    (28, 29, "Maniobra"),
    (30, 32, "Emergencias en el mar"),
    (33, 36, "Meteorología"),
    (37, 41, "Teoría de la navegación"),
    (42, 45, "Carta de navegación"),
]


# ── utilidades ────────────────────────────────────────────────────────────────

def log(msg=""):
    print(msg, flush=True)


def require_tool(name):
    if not shutil.which(name):
        sys.exit(f"Falta la herramienta '{name}'. Instala poppler/tesseract y añádelos al PATH.")


def sha256(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def slug(text):
    text = unicodedata.normalize("NFKD", text)
    text = "".join(c for c in text if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def norm_text(text):
    text = unicodedata.normalize("NFKD", text or "")
    text = "".join(c for c in text if not unicodedata.combining(c))
    text = text.lower()
    text = re.sub(r"[^a-z0-9]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def clean_line(text):
    text = re.sub(r"\s*(?:P\.E\.R\.|P\.N\.B\.|P\.Y\.|C\.Y\.).*$", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*[-–—]\s*TIPO\s*\d+\s*$", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*TIPO\s*\d+\s*$", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*\d+/\d+\s*$", "", text)
    text = re.sub(r"\s+([.,;:!?])", r"\1", text)
    text = re.sub(r"\s*([…])\s*", r"\1", text)
    text = re.sub(r"\s*[-–—]\s*$", "", text)
    return re.sub(r"\s+", " ", text).strip()


def module_from_key(text):
    key = "".join(c for c in unicodedata.normalize("NFKD", text.upper())
                  if not unicodedata.combining(c) and c.isalnum() or c in "()")
    return MODULE_KEYS.get(key)


# ── descarga / descubrimiento ─────────────────────────────────────────────────

def http_get(url, binary=False, timeout=60):
    req = urllib.request.Request(url, headers={
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
                      "(KHTML, like Gecko) Chrome/124 Safari/537.36",
        "Accept": "*/*",
    })
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        data = resp.read()
    return data if binary else data.decode("utf-8", "replace")


def download_pdf(url, dest):
    log(f"📥 Descargando PDF: {url}")
    try:
        data = http_get(url, binary=True)
    except Exception as exc:
        sys.exit(f"No se pudo descargar el PDF: {exc}\n"
                 "Si la web bloquea la descarga, descárgalo manualmente y usa --file.")
    if not data.startswith(b"%PDF"):
        sys.exit("La descarga no es un PDF (posible captcha o página de bloqueo). "
                 "Descárgalo manualmente y usa --file.")
    with open(dest, "wb") as f:
        f.write(data)
    log(f"✅ PDF descargado ({len(data)/1024:.1f} KB)")
    return dest


def discover(url):
    """Lista enlaces a PDF de una página de convocatoria (con fallback a lector)."""
    log(f"🔎 Buscando PDFs en: {url}")
    html = None
    try:
        html = http_get(url)
    except Exception as exc:
        log(f"   Aviso: acceso directo fallido ({exc}). Probando lector remoto…")
    if not html or "perfdrive" in html.lower() or "captcha" in html.lower():
        try:
            html = http_get("https://r.jina.ai/" + url)
        except Exception as exc:
            sys.exit(f"No se pudo leer la página: {exc}")

    links = set()
    for m in re.finditer(r"https?://[^\s\)\"'<>]+", html):
        link = m.group(0).replace("&amp;", "&")
        if "Certificado" in link or "ENS_" in link:
            continue
        if "/web/descarga?" in link and ".pdf" in link.lower():
            links.add(link)
        elif link.lower().endswith(".pdf"):
            links.add(link)

    if not links:
        log("No se han encontrado PDFs en esa página.")
        return []
    for i, link in enumerate(sorted(links), 1):
        log(f"  {i}. {link}")
    return sorted(links)


# ── extracción de líneas (texto vectorial u OCR) ──────────────────────────────

def render_pages(pdf, workdir, dpi):
    out = os.path.join(workdir, "page")
    subprocess.run(["pdftoppm", "-r", str(dpi), "-png", pdf, out],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    pages = {}
    for name in os.listdir(workdir):
        m = re.match(r"^page-(\d+)\.png$", name)
        if m:
            pages[int(m.group(1))] = os.path.join(workdir, name)
    return pages


def lines_from_xml(pdf, workdir, pages):
    xml_path = os.path.join(workdir, "exam.xml")
    subprocess.run(["pdftohtml", "-xml", "-i", pdf, xml_path],
                   check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    root = ET.parse(xml_path).getroot()
    lines = []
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
        for t in page.findall("text"):
            text = clean_line("".join(t.itertext()))
            if not text:
                continue
            try:
                left, top = float(t.get("left")), float(t.get("top"))
                width, height = float(t.get("width")), float(t.get("height"))
            except (TypeError, ValueError):
                continue
            fragments.append({
                "text": text,
                "x0": left * sx, "y0": top * sy,
                "x1": (left + width) * sx, "y1": (top + height) * sy,
            })

        # Unir fragmentos que están en la misma línea visual (misma Y, distinta X).
        # Algunos PDFs separan "19.- Regla" y "6. Para determinar…" en dos cajas.
        fragments.sort(key=lambda f: ((f["y0"] + f["y1"]) / 2, f["x0"]))
        clusters = []
        for frag in fragments:
            yc = (frag["y0"] + frag["y1"]) / 2
            if clusters and abs(yc - clusters[-1]["yc"]) <= 8:
                clusters[-1]["items"].append(frag)
            else:
                clusters.append({"yc": yc, "items": [frag]})

        for cluster in clusters:
            items = sorted(cluster["items"], key=lambda f: f["x0"])
            text = clean_line(" ".join(i["text"] for i in items))
            if not text:
                continue
            lines.append({
                "page": pno,
                "text": text,
                "x0": min(i["x0"] for i in items),
                "y0": min(i["y0"] for i in items),
                "x1": max(i["x1"] for i in items),
                "y1": max(i["y1"] for i in items),
                "conf": 100.0,
            })
    return lines


def lines_from_ocr(pages, lang="spa", psm="6"):
    if not shutil.which("tesseract"):
        return []
    lines = []
    for pno in sorted(pages):
        png = pages[pno]
        try:
            proc = subprocess.run(
                ["tesseract", png, "stdout", "-l", lang, "--psm", str(psm), "tsv"],
                check=True, capture_output=True, text=True, encoding="utf-8", errors="replace",
            )
        except subprocess.CalledProcessError:
            continue
        rows = proc.stdout.splitlines()[1:]
        groups = {}
        for row in rows:
            parts = row.split("\t")
            if len(parts) < 12:
                continue
            try:
                block, par, line = int(parts[2]), int(parts[3]), int(parts[4])
                left, top, width, height = int(parts[6]), int(parts[7]), int(parts[8]), int(parts[9])
                conf = float(parts[10])
                word = parts[11].strip()
            except ValueError:
                continue
            if not word:
                continue
            key = (block, par, line)
            g = groups.setdefault(key, {"words": [], "x0": left, "y0": top,
                                        "x1": left + width, "y1": top + height,
                                        "confs": []})
            g["words"].append(word)
            g["x0"] = min(g["x0"], left)
            g["y0"] = min(g["y0"], top)
            g["x1"] = max(g["x1"], left + width)
            g["y1"] = max(g["y1"], top + height)
            g["confs"].append(conf)
        for key in sorted(groups):
            g = groups[key]
            text = clean_line(" ".join(g["words"]))
            if not text:
                continue
            lines.append({
                "page": pno,
                "text": text,
                "x0": g["x0"], "y0": g["y0"], "x1": g["x1"], "y1": g["y1"],
                "conf": sum(g["confs"]) / len(g["confs"]) if g["confs"] else 0.0,
            })
    return lines


# ── parseo de preguntas ───────────────────────────────────────────────────────

def parse_questions(lines, license_type):
    questions = {}
    current_q = None
    current_opt = None
    current_module = None

    for line in lines:
        text = line["text"]
        if not text:
            continue

        heading = HEADING_RE.match(text)
        if heading:
            current_module = module_from_key(heading.group(1))
            current_opt = None
            continue

        if SKIP.match(text):
            continue

        # Encabezado de módulo suelto: "Elementos de amarre y fondeo."
        if len(text) <= 60:
            module_heading = module_from_key(text)
            if module_heading:
                current_module = module_heading
                current_opt = None
                continue

        mq = QUESTION_RE.match(text)
        if mq:
            n = int(mq.group(1))
            # Solo se abre pregunta nueva si la numeración avanza de uno en uno.
            # Un "4." dentro del enunciado de la 45 no debe sobrescribir la 4.
            # Un reinicio a 1 indica una sección nueva (p. ej. instrucciones → examen).
            if 1 <= n <= 200 and (
                current_q is None
                or n == current_q + 1
                or (
                    n == 1
                    and current_q is not None
                    and current_q > 1
                    and not any(q["options"] for q in questions.values())
                )
            ):
                current_q = n
                current_opt = None
                questions[n] = {
                    "text": re.sub(r"^[\s\-–—.)]+", "", mq.group(2)).strip(),
                    "options": {},
                    "module": current_module,
                }
                continue

        mo = OPTION_RE.match(text)
        if mo and current_q is not None:
            letter = mo.group(1).lower()
            current_opt = letter
            questions[current_q]["options"][letter] = {
                "text": re.sub(r"^[\s\-–—.)]+", "", mo.group(2)).strip(),
                "boxes": [(line["page"], line["x0"], line["y0"], line["x1"], line["y1"])],
            }
            continue

        if current_q is None:
            continue

        if current_opt is not None:
            q = questions[current_q]["options"][current_opt]
            q["text"] = (q["text"] + " " + text).strip()
            q["boxes"].append((line["page"], line["x0"], line["y0"], line["x1"], line["y1"]))
        else:
            questions[current_q]["text"] = (questions[current_q]["text"] + " " + text).strip()

    # limpieza y módulos por defecto
    result = []
    for n in sorted(questions):
        q = questions[n]
        q["text"] = re.sub(r"\s+", " ", q["text"]).strip()
        opts = {}
        for letter in "abcd":
            o = q["options"].get(letter)
            opts[letter] = re.sub(r"\s+", " ", o["text"]).strip() if o else ""
        module = q["module"]
        if module is None and license_type == "PER":
            for a, b, name in PER_RANGES:
                if a <= n <= b:
                    module = name
                    break
        result.append({
            "question_order": n,
            "question_text": q["text"],
            "options_text": opts,
            "option_boxes": {l: q["options"][l]["boxes"] for l in q["options"]},
            "module": module,
        })
    return result


# ── detección de subrayados ───────────────────────────────────────────────────

def box_underlined(arr, box, threshold=190, below=10, full_box=False):
    x0, y0, x1, y1 = [int(round(v)) for v in box]
    width = x1 - x0
    if width < 12:
        return False
    need = 0.45 * width
    y_start = max(0, y0 if full_box else y1 - 6)
    y_end = min(arr.shape[0], y1 + below)
    for y in range(y_start, y_end):
        row = arr[y, max(0, x0):min(arr.shape[1], x1)]
        if row.size == 0:
            continue
        dark = row.max(axis=1) < threshold
        best = cur = 0
        for v in dark:
            cur = cur + 1 if v else 0
            if cur > best:
                best = cur
        if best >= need:
            return True
    return False


def detect_answers(questions, pages, ocr=False):
    images = {}
    for pno, path in pages.items():
        images[pno] = np.asarray(Image.open(path).convert("RGB")).astype(int)

    # En OCR el texto va rasterizado y el subrayado puede quedar gris o un poco
    # más abajo: se amplía el umbral y la banda de búsqueda.
    threshold = 215 if ocr else 190
    below = 18 if ocr else 10

    detected = {}
    for q in questions:
        letters = {}
        for letter, boxes in q["option_boxes"].items():
            hit = False
            for box in boxes:
                page, x0, y0, x1, y1 = box
                arr = images.get(page)
                if arr is not None and box_underlined(
                        arr, (x0, y0, x1, y1), threshold, below, full_box=ocr):
                    hit = True
                    break
            letters[letter] = hit
        detected[q["question_order"]] = letters
    return detected


# ── validación ────────────────────────────────────────────────────────────────

def validate(questions, detected, license_type, ocr_conf):
    issues = []
    expected = LICENSE_COUNT.get(license_type)
    if expected and len(questions) != expected:
        issues.append(f"Se esperaban {expected} preguntas y se han detectado {len(questions)}")

    for q in questions:
        n = q["question_order"]
        opts = q["options_text"]
        if any(not opts.get(l) for l in "abcd"):
            issues.append(f"Pregunta {n}: no tiene las cuatro opciones")
        if not q["module"]:
            issues.append(f"Pregunta {n}: módulo no identificado")
        letters = [l for l in "abcd" if detected.get(n, {}).get(l)]
        if len(letters) == 0:
            issues.append(f"Pregunta {n}: no se ha detectado respuesta subrayada")
        elif len(letters) > 1:
            issues.append(f"Pregunta {n}: varias respuestas subrayadas ({', '.join(letters)})")

    texts = [norm_text(q["question_text"]) for q in questions]
    dup = {t for t in texts if texts.count(t) > 1}
    if dup:
        issues.append(f"Hay {len(dup)} enunciados duplicados")

    if ocr_conf is not None and ocr_conf < 70:
        issues.append(f"Confianza media de OCR baja ({ocr_conf:.0f}/100); revisar páginas")

    return issues


# ── comparación con la base de datos ─────────────────────────────────────────

def read_env(path=".env"):
    env = {}
    if not os.path.exists(path):
        return env
    for line in open(path, encoding="utf-8"):
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")
    return env


def fetch_db_questions(exam_id):
    env = read_env()
    url = env.get("VITE_SUPABASE_URL")
    key = env.get("SUPABASE_SERVICE_ROLE_KEY") or env.get("VITE_SUPABASE_PUBLISHABLE_KEY")
    if not url or not key:
        return None, "Faltan VITE_SUPABASE_URL y clave en .env"
    endpoint = (f"{url}/rest/v1/questions?select=question_order,question_text,options,correct_index"
                f"&exam_id=eq.{exam_id}&order=question_order")
    req = urllib.request.Request(endpoint, headers={"apikey": key, "Authorization": f"Bearer {key}"})
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            return json.loads(resp.read().decode("utf-8")), None
    except Exception as exc:
        return None, str(exc)


def compare_with_db(questions, detected, exam_id):
    db, err = fetch_db_questions(exam_id)
    if err:
        return {"error": err}
    by_order = {q["question_order"]: q for q in questions}
    text_mismatch, answer_mismatch = [], []
    for row in db:
        n = row.get("question_order")
        q = by_order.get(n)
        if not q:
            continue
        if difflib.SequenceMatcher(None, norm_text(q["question_text"]),
                                   norm_text(row.get("question_text", ""))).ratio() < 0.9:
            text_mismatch.append(n)
        letters = [l for l in "abcd" if detected.get(n, {}).get(l)]
        if len(letters) == 1:
            db_idx = row.get("correct_index")
            db_letter = "abcd"[db_idx] if isinstance(db_idx, int) and 0 <= db_idx < 4 else None
            if db_letter and db_letter != letters[0]:
                answer_mismatch.append({"question": n, "db": db_letter, "pdf": letters[0]})
    return {
        "exam_id": exam_id,
        "db_questions": len(db),
        "text_mismatch": text_mismatch,
        "answer_mismatch": answer_mismatch,
        "ok": not text_mismatch and not answer_mismatch and len(db) == len(questions),
    }


# ── salida ────────────────────────────────────────────────────────────────────

def build_meta(args, pdf_path, pdf_url):
    month = args.month.capitalize() if args.month else None
    title = f"{args.license} - {args.region} - {month + ' ' if month else ''}{args.year}"
    return {
        "title": title,
        "region": args.region,
        "year": int(args.year),
        "month": month,
        "license_type": args.license,
        "pdf_url": pdf_url or "",
        "source_url": args.source_url or "",
        "local_file": os.path.abspath(pdf_path),
        "sha256": sha256(pdf_path),
        "generated_by": "exam-agent",
    }


def build_exam(questions, detected, license_type):
    exam = []
    for q in questions:
        letters = [l for l in "abcd" if detected.get(q["question_order"], {}).get(l)]
        correct = "abcd".index(letters[0]) if len(letters) == 1 else None
        exam.append({
            "question_order": q["question_order"],
            "question_text": q["question_text"],
            "options": [q["options_text"][l] for l in "abcd"],
            "correct_index": correct,
            "module": q["module"],
            "explanation": None,
            "image_url": None,
            "license_type": license_type,
        })
    return exam


def make_sql(exam_json, meta_json, out_dir):
    node = shutil.which("node")
    if not node:
        return None, "Node.js no disponible"
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "make-sql.mjs")
    try:
        proc = subprocess.run([node, script, exam_json, meta_json, out_dir],
                              capture_output=True, text=True, encoding="utf-8", errors="replace")
    except Exception as exc:
        return None, str(exc)
    if proc.returncode != 0:
        return None, (proc.stderr or proc.stdout).strip()[:500]
    return proc.stdout.strip().splitlines()[-1] if proc.stdout.strip() else None, None


def upload(exam_json, meta_json, pdf_path):
    node = shutil.which("node")
    if not node:
        return None, "Node.js no disponible"
    script = os.path.join(os.path.dirname(os.path.abspath(__file__)), "upload.mjs")
    proc = subprocess.run([node, script, exam_json, meta_json, pdf_path],
                          capture_output=True, text=True, encoding="utf-8", errors="replace")
    if proc.returncode != 0:
        return None, (proc.stderr or proc.stdout).strip()[:800]
    return proc.stdout.strip(), None


# ── principal ─────────────────────────────────────────────────────────────────

def main():
    ap = argparse.ArgumentParser(description="Agente de importación de exámenes náuticos")
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--file", help="PDF local")
    src.add_argument("--url", help="URL del PDF")
    src.add_argument("--discover", help="Página de convocatoria: lista sus PDFs")
    ap.add_argument("--region", default="Murcia")
    ap.add_argument("--year", type=int)
    ap.add_argument("--month")
    ap.add_argument("--license", default="PER", choices=["PER", "PNB", "PY", "CY"])
    ap.add_argument("--out", help="Carpeta de salida")
    ap.add_argument("--db-exam-id", type=int, help="Comparar con un examen existente en Supabase")
    ap.add_argument("--pdf-url", help="URL pública del PDF (para el SQL)")
    ap.add_argument("--source-url", help="Página oficial de la convocatoria")
    ap.add_argument("--explanations", help="JSON con explicaciones ya redactadas (por question_order)")
    ap.add_argument("--keep-pages", action="store_true", help="Guardar las imágenes de las páginas")
    ap.add_argument("--upload", action="store_true", help="Subir PDF y examen a Supabase si todo es válido")
    ap.add_argument("--ocr-lang", default="spa")
    args = ap.parse_args()

    if args.discover:
        discover(args.discover)
        return 0

    if not args.year:
        sys.exit("Indica --year (y opcionalmente --month).")

    require_tool("pdftohtml")
    require_tool("pdftoppm")

    workdir = tempfile.mkdtemp(prefix="exam-agent-")
    pdf_path = args.file
    if args.url:
        pdf_path = download_pdf(args.url, os.path.join(workdir, "exam.pdf"))
    elif not os.path.exists(pdf_path):
        sys.exit(f"No existe el PDF: {pdf_path}")

    log("\n📋 Extrayendo preguntas…")
    # 1) texto vectorial
    vector_pages = render_pages(pdf_path, workdir, 100)
    lines = lines_from_xml(pdf_path, workdir, vector_pages)
    text_chars = sum(len(l["text"]) for l in lines)
    ocr_conf = None
    ocr_used = False

    if text_chars < 500:
        log("   PDF sin texto suficiente: se intentará OCR (puede tardar).")
        require_tool("tesseract")
        ocr_pages = render_pages(pdf_path, workdir, 250)
        lines = lines_from_ocr(ocr_pages, args.ocr_lang)
        pages = ocr_pages
        ocr_used = True
        if not lines:
            sys.exit("El OCR no ha devuelto texto. El PDF puede estar en blanco o dañado.")
        ocr_conf = sum(l["conf"] for l in lines) / len(lines)
        log(f"   OCR: {len(lines)} líneas, confianza media {ocr_conf:.0f}/100")
    else:
        pages = vector_pages
        log(f"   Texto vectorial: {text_chars} caracteres")

    questions = parse_questions(lines, args.license)
    expected = LICENSE_COUNT.get(args.license, 45)

    # PDF híbrido: poco texto o muy pocas preguntas detectadas → reintentar con OCR.
    if not ocr_used and len(questions) < max(5, expected * 0.5):
        log("   Pocas preguntas con texto vectorial: reintentando con OCR…")
        require_tool("tesseract")
        ocr_pages = render_pages(pdf_path, workdir, 250)
        ocr_lines = lines_from_ocr(ocr_pages, args.ocr_lang)
        if ocr_lines:
            lines = ocr_lines
            pages = ocr_pages
            ocr_used = True
            ocr_conf = sum(l["conf"] for l in lines) / len(lines)
            questions = parse_questions(lines, args.license)
            log(f"   OCR: {len(lines)} líneas, confianza media {ocr_conf:.0f}/100")

    log(f"   Preguntas detectadas: {len(questions)}")

    log("\n🔍 Detectando respuestas subrayadas…")
    detected = detect_answers(questions, pages, ocr_used)

    log("\n✅ Validando…")
    issues = validate(questions, detected, args.license, ocr_conf)

    exam = build_exam(questions, detected, args.license)

    explanations_added = 0
    if args.explanations:
        try:
            raw = json.load(open(args.explanations, encoding="utf-8"))
            by_order = {q["question_order"]: q.get("explanation") for q in raw} if isinstance(raw, list) else raw
            for q in exam:
                text = by_order.get(q["question_order"]) or by_order.get(str(q["question_order"]))
                if text:
                    q["explanation"] = text
                    explanations_added += 1
        except Exception as exc:
            issues.append(f"No se pudieron leer las explicaciones: {exc}")

    meta = build_meta(args, pdf_path, args.pdf_url)

    db_cmp = None
    if args.db_exam_id:
        db_cmp = compare_with_db(questions, detected, args.db_exam_id)
        if "error" in db_cmp:
            issues.append(f"No se pudo comparar con la BD: {db_cmp['error']}")
        elif not db_cmp["ok"]:
            if db_cmp["text_mismatch"]:
                issues.append(f"La BD no coincide en el texto de {len(db_cmp['text_mismatch'])} preguntas")
            for m in db_cmp["answer_mismatch"]:
                issues.append(f"Pregunta {m['question']}: BD={m['db']} vs PDF={m['pdf']}")

    status = "ok" if not issues else "review"
    out_dir = args.out or os.path.join(
        "scripts", "exam-agent", "output",
        f"{slug(args.region)}_{args.year}_{slug(args.month or '')}_{args.license}".strip("_"),
    )
    os.makedirs(out_dir, exist_ok=True)

    exam_path = os.path.join(out_dir, "exam.json")
    meta_path = os.path.join(out_dir, "meta.json")
    report_path = os.path.join(out_dir, "report.json")
    json.dump(exam, open(exam_path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    json.dump(meta, open(meta_path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

    report = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "status": status,
        "region": args.region,
        "year": args.year,
        "month": meta["month"],
        "license_type": args.license,
        "questions": len(exam),
        "answers_detected": sum(1 for q in exam if q["correct_index"] is not None),
        "explanations": explanations_added,
        "duplicates_or_missing": sum(1 for q in exam if q["correct_index"] is None),
        "ocr_used": ocr_used,
        "ocr_mean_conf": round(ocr_conf, 1) if ocr_conf is not None else None,
        "issues": issues,
        "db_comparison": db_cmp,
        "files": {"exam": exam_path, "meta": meta_path, "pdf": os.path.abspath(pdf_path)},
    }

    sql_path, sql_err = make_sql(exam_path, meta_path, out_dir)
    if sql_path:
        report["files"]["sql"] = sql_path
    elif sql_err:
        report["sql_error"] = sql_err

    if args.keep_pages or status != "ok":
        pages_dir = os.path.join(out_dir, "pages")
        os.makedirs(pages_dir, exist_ok=True)
        for pno, path in pages.items():
            shutil.copyfile(path, os.path.join(pages_dir, f"page-{pno}.png"))
        report["files"]["pages"] = pages_dir

    if args.upload:
        if status != "ok":
            report["upload"] = {"skipped": True, "reason": "El informe tiene incidencias"}
        else:
            out, err = upload(exam_path, meta_path, pdf_path)
            report["upload"] = {"ok": err is None, "output": out, "error": err}

    json.dump(report, open(report_path, "w", encoding="utf-8"), ensure_ascii=False, indent=2)

    log("\n" + "═" * 60)
    log(f"Estado: {status.upper()}")
    log(f"Preguntas: {len(exam)} | Respuestas: {report['answers_detected']} | "
        f"Sin respuesta: {report['duplicates_or_missing']}")
    if issues:
        log("\nIncidencias:")
        for issue in issues:
            log(f"  • {issue}")
    if db_cmp and "error" not in db_cmp:
        log(f"\nComparación BD (exam {db_cmp['exam_id']}): "
            f"texto {len(db_cmp['text_mismatch'])} discrepancias, "
            f"respuestas {len(db_cmp['answer_mismatch'])} discrepancias")
    log(f"\nSalida: {out_dir}")
    log("  exam.json · meta.json · report.json" + (f" · {os.path.basename(sql_path)}" if sql_path else ""))
    log("═" * 60)

    if status != "ok":
        return 2
    return 0


if __name__ == "__main__":
    sys.exit(main())
