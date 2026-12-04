import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import path from 'node:path';
import { currentUser } from '@/lib/auth';
import { db, id, log, type Batch, type Institution } from '@/lib/db';
import { safeFilename } from '@/lib/validation';
import { verifySent } from '@/worker/google';
import { inspectGmailPrintPdf, renderPdfToPng } from '@/worker/evidence';

function error(message: string, status = 400) { return NextResponse.json({ error: message }, { status }); }

export async function POST(request: NextRequest) {
  const user = await currentUser();
  if (!user) return error('Sesi habis. Masuk kembali.', 401);
  if (request.headers.get('origin') && request.headers.get('origin') !== new URL(process.env.APP_URL || 'http://localhost:3000').origin) return error('Origin tidak diizinkan.', 403);
  const form = await request.formData();
  const batchId = String(form.get('batchId') || '');
  const institutionId = String(form.get('institutionId') || '');
  const batch = db.prepare('SELECT * FROM batches WHERE id=? AND user_id=?').get(batchId, user.id) as Batch | undefined;
  if (!batch || !['running', 'paused'].includes(batch.state)) return error('Batch aktif tidak ditemukan.', 404);
  const row = db.prepare('SELECT * FROM institutions WHERE id=? AND batch_id=?').get(institutionId, batchId) as Institution | undefined;
  if (!row?.message_id || row.status !== 'awaiting_gmail_pdf' || row.screenshot_path) return error('Instansi ini tidak menunggu PDF Cetak Gmail.');
  const file = form.get('file');
  if (!(file instanceof File) || file.size < 10 || file.size > 20 * 1024 * 1024 || !file.name.toLowerCase().endsWith('.pdf')) return error('Unggah PDF hasil Cetak Gmail, maksimal 20 MB.');

  let pdfPath = '';
  let pngPath = '';
  try {
    const bytes = Buffer.from(await file.arrayBuffer());
    if (bytes.subarray(0, 5).toString() !== '%PDF-') return error('File bukan PDF yang valid.');
    const message = await verifySent(batch, row);
    await inspectGmailPrintPdf(bytes, message);
    const dir = path.join(process.cwd(), 'evidence', user.id, batchId);
    await fs.mkdir(dir, { recursive: true });
    pdfPath = path.join(dir, `${safeFilename(row.name)}-${row.id.slice(0, 8)}-${id().slice(0, 8)}.pdf`);
    await fs.writeFile(pdfPath, bytes, { flag: 'wx' });
    pngPath = await renderPdfToPng(bytes, batch, row);
    db.transaction(() => {
      const saved = db.prepare("UPDATE institutions SET source_pdf_path=?,screenshot_path=?,status='evidence_captured',error=NULL,updated_at=CURRENT_TIMESTAMP WHERE id=? AND batch_id=? AND status='awaiting_gmail_pdf' AND screenshot_path IS NULL").run(pdfPath, pngPath, institutionId, batchId);
      if (!saved.changes) throw new Error('Bukti sudah diproses oleh permintaan lain. Muat ulang halaman.');
      log(batchId, institutionId, 'evidence_captured', 'PNG dari PDF hasil Cetak Gmail diverifikasi dan disimpan.');
    })();
    return NextResponse.json({ ok: true });
  } catch (cause) {
    if (pngPath) await fs.rm(pngPath, { force: true }).catch(() => {});
    if (pdfPath) await fs.rm(pdfPath, { force: true }).catch(() => {});
    return error((cause as Error).message);
  }
}
