import { NextResponse } from 'next/server';
import { randomBytes } from 'node:crypto';
import { oauth, scopes } from '@/lib/auth';
import { db } from '@/lib/db';
export async function GET() {
  try {
    const state=randomBytes(24).toString('base64url');
    db.prepare('INSERT INTO oauth_states(state) VALUES(?)').run(state);
    const url=oauth().generateAuthUrl({access_type:'offline',prompt:'consent',include_granted_scopes:true,scope:scopes,state});
    return NextResponse.redirect(url);
  } catch(e) { return NextResponse.redirect(new URL(`/?error=${encodeURIComponent((e as Error).message)}`,process.env.APP_URL||'http://localhost:3000')); }
}
