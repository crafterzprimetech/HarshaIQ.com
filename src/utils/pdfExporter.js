import { api } from '../services/api';

function wrapCanvasLines(ctx, text, maxWidth) {
  const words = text.split(/(\s+)/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const candidate = current + word;
    if (ctx.measureText(candidate).width > maxWidth && current.trim()) {
      lines.push(current.trimEnd());
      current = word.trimStart();
    } else {
      current = candidate;
    }
  }
  if (current.trim() || lines.length === 0) {
    lines.push(current.trimEnd());
  }
  return lines;
}

function buildPdfFromJpegPages(pageJpegs) {
  const encoder = new TextEncoder();
  const chunks = [];
  let byteLength = 0;
  const pushBytes = (bytes) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const pushText = (str) => pushBytes(encoder.encode(str));

  pushText('%PDF-1.4\n');
  const offsets = [0];
  const pageCount = pageJpegs.length;
  // Object IDs: 1=Catalog, 2=Pages, then for each page i: pageId=3+i*3, imgId=4+i*3, contentId=5+i*3
  const pageIds = pageJpegs.map((_, idx) => 3 + idx * 3);

  offsets.push(byteLength);
  pushText('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  offsets.push(byteLength);
  pushText(`2 0 obj\n<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pageCount} >>\nendobj\n`);

  pageJpegs.forEach((page, idx) => {
    const pageId = 3 + idx * 3;
    const imgId = 4 + idx * 3;
    const contentId = 5 + idx * 3;

    offsets.push(byteLength);
    pushText(
      `${pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] `
      + `/Resources << /XObject << /Im0 ${imgId} 0 R >> >> /Contents ${contentId} 0 R >>\nendobj\n`
    );

    offsets.push(byteLength);
    pushText(
      `${imgId} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} `
      + `/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`
    );
    pushBytes(page.bytes);
    pushText('\nendstream\nendobj\n');

    const streamStr = 'q\n595 0 0 842 0 0 cm\n/Im0 Do\nQ\n';
    offsets.push(byteLength);
    pushText(`${contentId} 0 obj\n<< /Length ${streamStr.length} >>\nstream\n${streamStr}endstream\nendobj\n`);
  });

  const xrefStart = byteLength;
  pushText(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i += 1) {
    pushText(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushText(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`);

  return new Blob(chunks, { type: 'application/pdf' });
}

function buildUnicodeCanvasPdf(title, content) {
  const width = 1240;
  const height = 1754;
  const marginX = 96;
  const maxTextWidth = width - marginX * 2;
  const pages = [];

  const createPage = () => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = '#111111';
    return { canvas, ctx };
  };

  let { canvas, ctx } = createPage();
  let y = 110;

  const nextPage = () => {
    pages.push(canvas);
    ({ canvas, ctx } = createPage());
    y = 110;
  };

  const drawWrapped = (text, font, lineHeight, color = '#111111') => {
    ctx.font = font;
    ctx.fillStyle = color;
    const lines = wrapCanvasLines(ctx, text, maxTextWidth);
    for (const line of lines) {
      if (y + lineHeight > height - 90) {
        nextPage();
        ctx.font = font;
        ctx.fillStyle = color;
      }
      ctx.fillText(line, marginX, y);
      y += lineHeight;
    }
  };

  drawWrapped(title || 'Harsha AI Document', '600 36px Inter, "Noto Sans Tamil", sans-serif', 48);
  y += 16;

  let inCode = false;
  for (const rawLine of content.replace(/\r\n/g, '\n').split('\n')) {
    const line = rawLine.trimEnd();
    if (line.trim().startsWith('```')) {
      inCode = !inCode;
      y += 10;
      continue;
    }
    if (inCode) {
      drawWrapped(line || ' ', '400 22px "JetBrains Mono", monospace', 32, '#1f2937');
      continue;
    }
    const trimmed = line.trim();
    if (!trimmed) {
      y += 16;
      continue;
    }
    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) {
      y += 8;
      drawWrapped(heading[2].replace(/\*\*/g, ''), '600 28px Inter, "Noto Sans Tamil", sans-serif', 40);
      continue;
    }
    const clean = trimmed.replace(/\*\*/g, '').replace(/`([^`]+)`/g, '$1');
    drawWrapped(clean, '400 24px Inter, "Noto Sans Tamil", sans-serif', 38);
  }
  pages.push(canvas);

  const pageJpegs = pages.map((pageCanvas, idx) => {
    const pageCtx = pageCanvas.getContext('2d');
    pageCtx.font = '400 18px Inter, sans-serif';
    pageCtx.fillStyle = '#6b7280';
    pageCtx.fillText(`Harsha AI — Page ${idx + 1} of ${pages.length}`, marginX, height - 42);

    const dataUrl = pageCanvas.toDataURL('image/jpeg', 0.92);
    const base64 = dataUrl.split(',')[1];
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return { width, height, bytes };
  });

  return buildPdfFromJpegPages(pageJpegs);
}

export async function generatePdfBlob(title, content) {
  const hasNonLatin = /[^\x00-\xFF]/.test(`${title}\n${content}`);
  if (hasNonLatin && typeof document !== 'undefined') {
    return buildUnicodeCanvasPdf(title, content);
  }
  return api.exportPdf(title, content);
}
