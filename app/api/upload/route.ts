import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { db, id } from '@/lib/db';
import fs from 'node:fs/promises';
import path from 'node:path';
const allowed=new Set(['image/png','image/jpeg','application/pdf']);
export async function POST(request:NextRequest) {
  const user=await currentUser();
  if(!user) return NextResponse.json({error:'Sesi habis.'},{status:401});
  if(request.headers.get('origin') && request.headers.get('origin')!==new URL(process.env.APP_URL||'http://localhost:3000').origin) return NextResponse.json({error:'Origin tidak diizinkan.'},{status:403});
  const form=await request.formData();
  const batchId=String(form.get('batchId')||'');
  const batch=db.prepare('SELECT id,state FROM batches WHERE id=? AND user_id=?').get(batchId,user.id) as {id:string;state:string}|undefined;
  if(!batch || batch.state!=='draft') return NextResponse.json({error:'Batch draft tidak ditemukan.'},{status:404});
  const file=form.get('file');
  if(!(file instanceof File) || !allowed.has(file.type) || file.size>20*1024*1024 || file.size===0) return NextResponse.json({error:'Gunakan PNG, JPG, atau PDF maksimal 20 MB.'},{status:400});
  const bytes=Buffer.from(await file.arrayBuffer());
  const valid=file.type==='image/png'?bytes.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')):file.type==='image/jpeg'?bytes.subarray(0,3).equals(Buffer.from('ffd8ff','hex')):bytes.subarray(0,4).toString()==='%PDF';
  if(!valid) return NextResponse.json({error:'Isi file tidak cocok dengan jenisnya.'},{status:400});
  const dir=path.join(process.cwd(),'uploads',user.id,batchId);
  await fs.mkdir(dir,{recursive:true});
  const aid=id(), filePath=path.join(dir,aid);
  await fs.writeFile(filePath,bytes,{flag:'wx'});
  db.prepare('INSERT INTO attachments(id,batch_id,original_name,storage_path,mime,size) VALUES(?,?,?,?,?,?)').run(aid,batchId,file.name,filePath,file.type,file.size);
  return NextResponse.json({ok:true,id:aid,name:file.name});
}
