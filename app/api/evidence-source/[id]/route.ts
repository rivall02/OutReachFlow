import { NextRequest, NextResponse } from 'next/server';
import fs from 'node:fs/promises';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';

export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: 'Sesi habis.' }, { status: 401 });
  const { id } = await params;
  const row = db.prepare('SELECT source_pdf_path FROM institutions JOIN batches ON batches.id=institutions.batch_id WHERE institutions.id=? AND batches.user_id=?').get(id, user.id) as { source_pdf_path: string | null } | undefined;
  if (!row?.source_pdf_path) return NextResponse.json({ error: 'PDF sumber belum tersedia.' }, { status: 404 });
  try {
    return new NextResponse(await fs.readFile(row.source_pdf_path), { headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment; filename="gmail-print.pdf"', 'Cache-Control': 'private, no-store' } });
  } catch { return NextResponse.json({ error: 'PDF sumber tidak ditemukan.' }, { status: 404 }); }
}
