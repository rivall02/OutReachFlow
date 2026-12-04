import { NextRequest, NextResponse } from 'next/server';
import { currentUser } from '@/lib/auth';
import { db } from '@/lib/db';
export async function GET(request:NextRequest) {
  const user=await currentUser();
  if(!user) return NextResponse.json({error:'Masuk dengan Google terlebih dahulu.'},{status:401});
  const batchId=request.nextUrl.searchParams.get('batch');
  const batches=db.prepare('SELECT id,name,notes,subject,state,mode,created_at FROM batches WHERE user_id=? ORDER BY created_at DESC').all(user.id);
  const batch=batchId?db.prepare('SELECT * FROM batches WHERE id=? AND user_id=?').get(batchId,user.id):null;
  const institutions=batch?db.prepare('SELECT * FROM institutions WHERE batch_id=? ORDER BY created_at,id').all(batchId):[];
  const candidates=batch?db.prepare('SELECT candidates.* FROM candidates JOIN institutions ON institutions.id=candidates.institution_id WHERE institutions.batch_id=?').all(batchId):[];
  const attachments=batch?db.prepare('SELECT id,batch_id,original_name,mime,size FROM attachments WHERE batch_id=?').all(batchId):[];
  const activity=batch?db.prepare('SELECT * FROM activity WHERE batch_id=? ORDER BY created_at DESC LIMIT 100').all(batchId):[];
  const settings=db.prepare('SELECT folder_id,sheet_id,sheet_tab,name_column,link_column,start_row FROM settings WHERE user_id=?').get(user.id);
  const worker=db.prepare('SELECT heartbeat,browser_email FROM worker WHERE id=1').get();
  return NextResponse.json({user:{id:user.id,email:user.email,name:user.name},settings,batches,batch,institutions,candidates,attachments,activity,worker,providers:{google:true,search:!!process.env.SEARCH_API_KEY}});
}
