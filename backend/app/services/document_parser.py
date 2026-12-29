import csv
import io
import re
import zipfile
import zlib
from xml.etree import ElementTree

MAX_DOCUMENT_BYTES = 5 * 1024 * 1024
MAX_EXTRACTED_CHARS = 80_000
MAX_PREVIEW_CHARS = 4_000

ALLOWED_EXTENSIONS = {".pdf", ".docx", ".txt", ".csv"}


class DocumentParseError(ValueError):
    """Raised when an uploaded file is unsupported or cannot be parsed."""


def _decode_text(data: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return data.decode(encoding)
        except UnicodeDecodeError:
            continue
    return data.decode("utf-8", errors="replace")


def _parse_txt(data: bytes) -> tuple[str, dict]:
    text = _decode_text(data).strip()
    if not text:
        raise DocumentParseError("The text file is empty.")
    lines = text.splitlines()
    return text[:MAX_EXTRACTED_CHARS], {"lines": len(lines)}


def _parse_csv(data: bytes) -> tuple[str, dict]:
    raw_text = _decode_text(data).strip()
    if not raw_text:
        raise DocumentParseError("The CSV file is empty.")
    reader = csv.reader(io.StringIO(raw_text))
    rows = list(reader)
    if not rows:
        raise DocumentParseError("The CSV file contains no rows.")

    headers = rows[0]
    formatted_lines = [" | ".join(cell.strip() for cell in row) for row in rows[:500]]
    text = "\n".join(formatted_lines)
    if len(rows) > 500:
        text += f"\n\n[Truncated preview: showing 500 of {len(rows)} rows]"
    return text[:MAX_EXTRACTED_CHARS], {
        "rows": len(rows),
        "columns": len(headers),
        "headers": headers[:30],
    }


def _parse_docx(data: bytes) -> tuple[str, dict]:
    try:
        with zipfile.ZipFile(io.BytesIO(data)) as archive:
            if "word/document.xml" not in archive.namelist():
                raise DocumentParseError("Invalid DOCX file: missing word/document.xml.")
            xml_bytes = archive.read("word/document.xml")
    except zipfile.BadZipFile as exc:
        raise DocumentParseError("The uploaded file is not a valid DOCX archive.") from exc

    root = ElementTree.fromstring(xml_bytes)
    ns = {"w": "http://schemas.openxmlformats.org/wordprocessingml/2006/main"}
    paragraphs: list[str] = []
    for para in root.findall(".//w:p", ns):
        texts = [node.text for node in para.findall(".//w:t", ns) if node.text]
        line = "".join(texts).strip()
        if line:
            paragraphs.append(line)

    text = "\n\n".join(paragraphs).strip()
    if not text:
        raise DocumentParseError("No readable text found inside the DOCX file.")
    return text[:MAX_EXTRACTED_CHARS], {"paragraphs": len(paragraphs)}


def _extract_pdf_text_fallback(data: bytes) -> str:
    """Lightweight pure-Python PDF text extractor for FlateDecode/plain streams."""
    chunks: list[str] = []
    for match in re.finditer(rb"stream\r?\n(.*?)\r?\nendstream", data, re.DOTALL):
        stream_bytes = match.group(1)
        decoded_stream = None
        for candidate in (stream_bytes,):
            try:
                decoded_stream = zlib.decompress(candidate)
                break
            except zlib.error:
                decoded_stream = candidate
        if not decoded_stream:
            continue

        text_data = decoded_stream.decode("latin-1", errors="ignore")
        for block in re.findall(r"BT(.*?)ET", text_data, re.DOTALL):
            literals = re.findall(r"\(([^()\\]*(?:\\.[^()\\]*)*)\)", block)
            if literals:
                cleaned = " ".join(
                    lit.replace(r"\(", "(").replace(r"\)", ")").replace(r"\\", "\\")
                    for lit in literals
                ).strip()
                if cleaned:
                    chunks.append(cleaned)
    return "\n".join(chunks).strip()


def _parse_pdf(data: bytes) -> tuple[str, dict]:
    if not data.startswith(b"%PDF"):
        raise DocumentParseError("The uploaded file is not a valid PDF.")

    page_count = len(re.findall(rb"/Type\s*/Page\b", data)) or None
    extracted = ""
    try:
        from pypdf import PdfReader  # type: ignore[import-not-found]

        reader = PdfReader(io.BytesIO(data))
        page_count = len(reader.pages)
        pages_text = [(page.extract_text() or "").strip() for page in reader.pages[:50]]
        extracted = "\n\n".join(p for p in pages_text if p).strip()
    except ImportError:
        extracted = _extract_pdf_text_fallback(data)
    except Exception:
        extracted = _extract_pdf_text_fallback(data)

    if not extracted:
        extracted = (
            "[PDF binary uploaded. Visual/compressed PDF content will be read "
            "directly by Gemini when you summarize or ask questions about this document.]"
        )
    return extracted[:MAX_EXTRACTED_CHARS], {"pages": page_count}


def parse_document(filename: str, data: bytes) -> dict:
    if not data:
        raise DocumentParseError("The uploaded file is empty.")
    if len(data) > MAX_DOCUMENT_BYTES:
        raise DocumentParseError("Documents must be 5 MB or smaller.")

    lower = (filename or "").lower().strip()
    ext = "." + lower.rsplit(".", 1)[-1] if "." in lower else ""
    if ext not in ALLOWED_EXTENSIONS:
        raise DocumentParseError("Supported document formats are PDF, DOCX, TXT, and CSV.")

    file_type = ext.lstrip(".")
    if ext == ".txt":
        text, meta = _parse_txt(data)
    elif ext == ".csv":
        text, meta = _parse_csv(data)
    elif ext == ".docx":
        text, meta = _parse_docx(data)
    else:
        text, meta = _parse_pdf(data)

    return {
        "file_type": file_type,
        "content_text": text,
        "preview_text": text[:MAX_PREVIEW_CHARS],
        "char_count": len(text),
        "meta": meta,
        "raw_bytes": data if ext == ".pdf" else None,
    }
