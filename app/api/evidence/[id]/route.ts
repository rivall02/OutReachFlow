import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
import fs from 'node:fs/promises';
export async function GET(_request:NextRequest,{params}:{params:Promise<{id:string}>}) {
  const user=await currentUser();
  if(!user) return NextResponse.json({error:'Sesi habis.'},{status:401});
  const {id}=await params;
  const row=db.prepare('SELECT screenshot_path FROM institutions JOIN batches ON batches.id=institutions.batch_id WHERE institutions.id=? AND batches.user_id=?').get(id,user.id) as {screenshot_path:string|null}|undefined;
  if(!row?.screenshot_path) return NextResponse.json({error:'Bukti belum tersedia.'},{status:404});
  try {return new NextResponse(await fs.readFile(row.screenshot_path),{headers:{'Content-Type':'image/png','Content-Disposition':'inline; filename="evidence.png"','Cache-Control':'private, no-store'}});} catch {return NextResponse.json({error:'File bukti tidak ditemukan.'},{status:404});}
}
