import { NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { db } from '@/lib/db';
export async function POST() {
  const cookie=(await cookies()).get('of_session')?.value;
  if(cookie) db.prepare('DELETE FROM sessions WHERE id=?').run(cookie);
  const response=NextResponse.json({ok:true});
  response.cookies.delete('of_session');
  return response;
}
