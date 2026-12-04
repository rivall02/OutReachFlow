import fs from 'node:fs/promises';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { safeFilename } from '../lib/validation';
import type { Batch, Institution } from '../lib/db';
import type { VerifiedSentMessage } from './google';

function normalized(value: string) {
  return value.normalize('NFKC').replace(/\s+/g, ' ').trim().toLowerCase();
}

export async function inspectGmailPrintPdf(pdf: Buffer, message: VerifiedSentMessage) {
  const task = getDocument({ data: Uint8Array.from(pdf) });
  const document = await task.promise;
  try {
    if (document.numPages < 1 || document.numPages > 12) throw new Error('PDF harus berisi 1–12 halaman.');
    const pages: string[] = [];
    for (let index = 1; index <= document.numPages; index++) {
      const page = await document.getPage(index);
      const content = await page.getTextContent();
      pages.push(content.items.map(item => 'str' in item ? item.str : '').join(' '));
    }
    const text = normalized(pages.join(' '));
    const compact = text.replace(/\s+/g, '');
    if (!text.includes(normalized(message.subject)) || !compact.includes(normalized(message.sender).replace(/\s+/g, '')) || !compact.includes(normalized(message.recipient).replace(/\s+/g, ''))) {
      throw new Error('PDF tidak memuat subjek, pengirim, dan penerima yang cocok dengan pesan Gmail Sent. Cetak pesan individual yang benar dari Gmail.');
    }
    return document.numPages;
  } finally { await task.destroy(); }
}

export async function renderPdfToPng(pdf: Buffer, batch: Batch, row: Institution, outputRoot = process.cwd()) {
  const task = getDocument({ data: Uint8Array.from(pdf) });
  const document = await task.promise;
  try {
    if (document.numPages < 1 || document.numPages > 12) throw new Error('PDF harus berisi 1–12 halaman.');
    const pages = [];
    for (let index = 1; index <= document.numPages; index++) {
      const page = await document.getPage(index);
      const viewport = page.getViewport({ scale: 1.6 });
      if (viewport.width > 3000 || viewport.height > 5000) throw new Error('Ukuran halaman PDF terlalu besar untuk bukti PNG.');
      const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
      await page.render({ canvasContext: canvas.getContext('2d') as never, viewport, canvas: canvas as never }).promise;
      pages.push(canvas);
    }
    const gap = 12;
    const width = Math.max(...pages.map(page => page.width));
    const height = pages.reduce((sum, page) => sum + page.height, 0) + gap * (pages.length - 1);
    if (height > 24000 || width * height > 60_000_000) throw new Error('PDF terlalu besar untuk satu bukti PNG.');
    const combined = createCanvas(width, height);
    const context = combined.getContext('2d');
    context.fillStyle = '#e8eee9';
    context.fillRect(0, 0, width, height);
    let top = 0;
    for (const page of pages) {
      context.drawImage(page, Math.floor((width - page.width) / 2), top);
      top += page.height + gap;
    }
    const dir = path.join(outputRoot, 'evidence', batch.user_id, batch.id);
    await fs.mkdir(dir, { recursive: true });
    const filePath = path.join(dir, `${safeFilename(row.name)}-${row.id.slice(0, 8)}-${crypto.randomUUID().slice(0, 8)}.png`);
    await fs.writeFile(filePath, await combined.encode('png'), { flag: 'wx' });
    return filePath;
  } finally { await task.destroy(); }
}
