import io
import re
import textwrap
import zipfile
from xml.sax.saxutils import escape

CONTENT_TYPES_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>
"""

RELS_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>
"""

DOC_RELS_XML = """<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"/>
"""


def _strip_inline_markdown(text: str) -> str:
    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r"\1 (\2)", text)
    text = text.replace("`", "")
    return text


def _docx_runs(text: str, *, bold: bool = False, mono: bool = False, size_half_pts: int = 22) -> str:
    segments = re.split(r"(\*\*[^*]+\*\*)", text)
    runs: list[str] = []
    for seg in segments:
        if not seg:
            continue
        is_bold = bold
        val = seg
        if seg.startswith("**") and seg.endswith("**") and len(seg) > 4:
            is_bold = True
            val = seg[2:-2]
        rpr_parts = [f'<w:sz w:val="{size_half_pts}"/><w:szCs w:val="{size_half_pts}"/>']
        if is_bold:
            rpr_parts.append("<w:b/>")
        if mono:
            rpr_parts.append('<w:rFonts w:ascii="Courier New" w:hAnsi="Courier New"/>')
        else:
            rpr_parts.append('<w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/>')
        runs.append(
            f'<w:r><w:rPr>{"".join(rpr_parts)}</w:rPr>'
            f'<w:t xml:space="preserve">{escape(val)}</w:t></w:r>'
        )
    return "".join(runs) or '<w:r><w:t xml:space="preserve"></w:t></w:r>'


def _docx_paragraph(
    text: str,
    *,
    bold: bool = False,
    mono: bool = False,
    size_half_pts: int = 22,
    space_after: int = 120,
    left_indent: int = 0,
) -> str:
    ppr = [f'<w:spacing w:after="{space_after}" w:line="312" w:lineRule="auto"/>']
    if left_indent:
        ppr.append(f'<w:ind w:left="{left_indent}"/>')
    return (
        f'<w:p><w:pPr>{"".join(ppr)}</w:pPr>'
        f"{_docx_runs(text, bold=bold, mono=mono, size_half_pts=size_half_pts)}</w:p>"
    )


def build_docx(title: str, content: str) -> bytes:
    paragraphs: list[str] = [
        _docx_paragraph(title.strip() or "Harsha AI Document", bold=True, size_half_pts=32, space_after=200)
    ]
    in_code = False
    for raw_line in content.replace("\r\n", "\n").split("\n"):
        line = raw_line.rstrip()
        if line.strip().startswith("```"):
            in_code = not in_code
            continue
        if in_code:
            paragraphs.append(
                _docx_paragraph(line or " ", mono=True, size_half_pts=19, space_after=40, left_indent=360)
            )
            continue
        stripped = line.strip()
        if not stripped:
            paragraphs.append(_docx_paragraph("", space_after=80))
            continue
        heading_match = re.match(r"^(#{1,4})\s+(.+)$", stripped)
        if heading_match:
            level = len(heading_match.group(1))
            sizes = {1: 30, 2: 26, 3: 24, 4: 22}
            paragraphs.append(
                _docx_paragraph(
                    _strip_inline_markdown(heading_match.group(2)),
                    bold=True,
                    size_half_pts=sizes.get(level, 22),
                    space_after=140,
                )
            )
            continue
        bullet_match = re.match(r"^[-*+]\s+(.+)$", stripped)
        if bullet_match:
            paragraphs.append(
                _docx_paragraph(
                    f"• {_strip_inline_markdown(bullet_match.group(1))}",
                    space_after=80,
                    left_indent=360,
                )
            )
            continue
        num_match = re.match(r"^(\d+\.)\s+(.+)$", stripped)
        if num_match:
            paragraphs.append(
                _docx_paragraph(
                    f"{num_match.group(1)} {_strip_inline_markdown(num_match.group(2))}",
                    space_after=80,
                    left_indent=360,
                )
            )
            continue
        paragraphs.append(_docx_paragraph(_strip_inline_markdown(stripped), space_after=120))

    document_xml = (
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
        '<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">'
        f'<w:body>{"".join(paragraphs)}'
        '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
        '<w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>'
        "</w:body></w:document>"
    )

    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        archive.writestr("[Content_Types].xml", CONTENT_TYPES_XML)
        archive.writestr("_rels/.rels", RELS_XML)
        archive.writestr("word/_rels/document.xml.rels", DOC_RELS_XML)
        archive.writestr("word/document.xml", document_xml.encode("utf-8"))
    return buffer.getvalue()


def _pdf_escape(text: str) -> str:
    latin = text.encode("latin-1", errors="replace").decode("latin-1")
    return latin.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


def build_pdf(title: str, content: str) -> bytes:
    """Build a valid multi-page PDF 1.4 document with standard Type1 fonts."""
    styled_lines: list[tuple[str, int, str]] = []  # (font_key, font_size, text)
    for wrapped in textwrap.wrap(title.strip() or "Harsha AI Document", width=65) or ["Harsha AI Document"]:
        styled_lines.append(("F2", 16, wrapped))
    styled_lines.append(("F1", 11, ""))

    in_code = False
    for raw_line in content.replace("\r\n", "\n").split("\n"):
        line = raw_line.rstrip()
        if line.strip().startswith("```"):
            in_code = not in_code
            styled_lines.append(("F1", 10, ""))
            continue
        if in_code:
            for chunk in textwrap.wrap(line, width=78, replace_whitespace=False) or [""]:
                styled_lines.append(("F3", 9, f"  {chunk}"))
            continue
        stripped = line.strip()
        if not stripped:
            styled_lines.append(("F1", 10, ""))
            continue
        heading_match = re.match(r"^(#{1,4})\s+(.+)$", stripped)
        if heading_match:
            clean = _strip_inline_markdown(heading_match.group(2)).replace("**", "")
            for chunk in textwrap.wrap(clean, width=72):
                styled_lines.append(("F2", 13, chunk))
            continue
        clean_body = _strip_inline_markdown(stripped).replace("**", "")
        bullet_match = re.match(r"^[-*+]\s+(.+)$", clean_body)
        if bullet_match:
            wrapped = textwrap.wrap(bullet_match.group(1), width=82) or [""]
            for idx, chunk in enumerate(wrapped):
                prefix = "- " if idx == 0 else "  "
                styled_lines.append(("F1", 11, f"  {prefix}{chunk}"))
            continue
        for chunk in textwrap.wrap(clean_body, width=86) or [""]:
            styled_lines.append(("F1", 11, chunk))

    pages: list[list[tuple[str, int, str, int]]] = []
    current_page: list[tuple[str, int, str, int]] = []
    y = 785
    for font_key, font_size, text in styled_lines:
        line_step = font_size + 6
        if y - line_step < 55:
            pages.append(current_page)
            current_page = []
            y = 785
        current_page.append((font_key, font_size, text, y))
        y -= line_step
    if current_page or not pages:
        pages.append(current_page)

    objects: list[bytes] = []
    page_ids: list[int] = []
    font_f1_id = 3
    font_f2_id = 4
    font_f3_id = 5
    next_id = 6

    page_entries: list[tuple[int, int, bytes]] = []
    for page_num, page_lines in enumerate(pages, start=1):
        commands = ["BT"]
        for font_key, font_size, text, pos_y in page_lines:
            if not text:
                continue
            commands.append(f"/{font_key} {font_size} Tf")
            commands.append(f"1 0 0 1 50 {pos_y} Tm")
            commands.append(f"({_pdf_escape(text)}) Tj")
        commands.append("/F1 9 Tf")
        commands.append("1 0 0 1 50 30 Tm")
        commands.append(f"(Harsha AI - Page {page_num} of {len(pages)}) Tj")
        commands.append("ET")
        stream_bytes = "\n".join(commands).encode("latin-1", errors="replace")

        page_id = next_id
        content_id = next_id + 1
        next_id += 2
        page_ids.append(page_id)
        page_entries.append((page_id, content_id, stream_bytes))

    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {len(page_ids)} >>\nendobj\n".encode("ascii"))
    objects.append(b"3 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n")
    objects.append(b"4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>\nendobj\n")
    objects.append(b"5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Courier >>\nendobj\n")

    for page_id, content_id, stream_bytes in page_entries:
        page_obj = (
            f"{page_id} 0 obj\n"
            f"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            f"/Resources << /Font << /F1 {font_f1_id} 0 R /F2 {font_f2_id} 0 R /F3 {font_f3_id} 0 R >> >> "
            f"/Contents {content_id} 0 R >>\nendobj\n"
        ).encode("ascii")
        content_obj = (
            f"{content_id} 0 obj\n<< /Length {len(stream_bytes)} >>\nstream\n".encode("ascii")
            + stream_bytes
            + b"\nendstream\nendobj\n"
        )
        objects.append(page_obj)
        objects.append(content_obj)

    pdf = bytearray(b"%PDF-1.4\n%\xe2\xe3\xcf\xd3\n")
    offsets: list[int] = [0]
    for obj in objects:
        offsets.append(len(pdf))
        pdf.extend(obj)

    xref_pos = len(pdf)
    pdf.extend(f"xref\n0 {len(offsets)}\n".encode("ascii"))
    pdf.extend(b"0000000000 65535 f \n")
    for offset in offsets[1:]:
        pdf.extend(f"{offset:010d} 00000 n \n".encode("ascii"))
    pdf.extend(
        f"trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("ascii")
    )
    return bytes(pdf)
