import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sesi habis.' }, { status: 401 });
  const { id } = await params;
  const row = db.prepare('SELECT source_eml_path,source_pdf_path FROM institutions JOIN batches ON batches.id=institutions.batch_id WHERE institutions.id=? AND batches.user_id=?').get(id, user.id) as { source_eml_path: string | null; source_pdf_path: string | null } | undefined;
  const source=row?.source_eml_path||row?.source_pdf_path;
  if (!source) return NextResponse.json({ error: 'Berkas sumber belum tersedia.' }, { status: 404 });
  try {
    const eml=!!row?.source_eml_path;
    return new NextResponse(await fs.readFile(source), { headers: { 'Content-Type': eml?'message/rfc822':'application/pdf', 'Content-Disposition': `attachment; filename="${eml?'original-message.eml':'gmail-print.pdf'}"`, 'Cache-Control': 'private, no-store' } });
  } catch { return NextResponse.json({ error: 'Berkas sumber tidak ditemukan.' }, { status: 404 }); }
}
