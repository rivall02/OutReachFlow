import { describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { inspectGmailPrintPdf, renderPdfToPng } from '../worker/evidence';
import type { Batch, Institution } from '../lib/db';
import type { VerifiedSentMessage } from '../worker/google';

describe('PNG dari PDF Cetak Gmail', () => {
  it('memeriksa identitas pesan dan merender seluruh halaman PDF yang diunggah', async () => {
    const root = mkdtempSync(path.join(tmpdir(), 'outreachflow-evidence-'));
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      const page = await browser.newPage();
      await page.setContent(`<h1>Undangan Kompetisi</h1><p>From: sender@example.com</p><p>To: recipient@example.com</p>${'<p>Isi pesan dari Gmail Sent.</p>'.repeat(100)}`);
      const pdf = await page.pdf({ format: 'A4' });
      const message: VerifiedSentMessage = { gmailMessageId: 'gmail-id', rfcMessageId: '<id@example.com>', sender: 'sender@example.com', recipient: 'recipient@example.com', subject: 'Undangan Kompetisi', sentAt: new Date('2026-12-04T01:00:00Z'), text: 'Isi pesan dari Gmail Sent.', html: '', attachments: [] };
      expect(await inspectGmailPrintPdf(pdf, message)).toBeGreaterThan(1);
      await expect(inspectGmailPrintPdf(pdf, { ...message, recipient: 'other@example.com' })).rejects.toThrow('tidak memuat subjek');
      const batch = { id: 'batch', user_id: 'user' } as Batch;
      const row = { id: 'institution', name: 'Universitas Contoh' } as Institution;
      const file = await renderPdfToPng(pdf, batch, row, root);
      const png = await readFile(file);
      expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
      expect(png.readUInt32BE(16)).toBeGreaterThan(800);
      expect(png.readUInt32BE(20)).toBeGreaterThan(2000);
    } finally { await browser.close(); rmSync(root, { recursive: true, force: true }); }
  }, 45000);
});
