import { NextRequest, NextResponse } from 'next/server';
import { google } from 'googleapis';
import { randomBytes } from 'node:crypto';
import { db } from '@/lib/db';
import { encrypt, oauth } from '@/lib/auth';
import { googleAccountAllowed } from '@/lib/access';
export async function GET(request:NextRequest) {
  const base=process.env.APP_URL||'http://localhost:3000';
  const state=request.nextUrl.searchParams.get('state');
  const code=request.nextUrl.searchParams.get('code');
  if (!state || !code || !db.prepare('DELETE FROM oauth_states WHERE state=? AND created_at > datetime(\'now\',\'-10 minutes\') RETURNING state').get(state)) return NextResponse.redirect(`${base}/?error=OAuth%20state%20tidak%20valid`);
  try {
    const client=oauth();
    const {tokens}=await client.getToken(code);
    client.setCredentials(tokens);
    const profile=(await google.oauth2({version:'v2',auth:client}).userinfo.get()).data;
    if (!profile.email || !profile.id) throw new Error('Identitas akun Google tidak tersedia.');
    if (!googleAccountAllowed(profile.email,process.env.NODE_ENV,process.env.ALLOWED_GOOGLE_EMAILS)) throw new Error('Akun ini tidak diizinkan menggunakan OutreachFlow.');
    const existing=db.prepare('SELECT id,token_cipher FROM users WHERE id=?').get(profile.id) as {id:string;token_cipher:string}|undefined;
    if (!tokens.refresh_token && !existing?.token_cipher) throw new Error('Google tidak memberikan refresh token. Cabut akses aplikasi lalu hubungkan ulang.');
    const tokenCipher=tokens.refresh_token ? encrypt(tokens) : existing!.token_cipher;
    db.prepare('INSERT INTO users(id,email,name,token_cipher) VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET email=excluded.email,name=excluded.name,token_cipher=excluded.token_cipher').run(profile.id,profile.email,profile.name||profile.email,tokenCipher);
    db.prepare('INSERT OR IGNORE INTO settings(user_id) VALUES(?)').run(profile.id);
    const sid=randomBytes(32).toString('base64url');
    db.prepare("INSERT INTO sessions(id,user_id,expires_at) VALUES(?,?,datetime('now','+30 days'))").run(sid,profile.id);
    const response=NextResponse.redirect(base);
    response.cookies.set('of_session',sid,{httpOnly:true,sameSite:'lax',secure:base.startsWith('https:'),path:'/',maxAge:60*60*24*30});
    return response;
  } catch(e) {return NextResponse.redirect(`${base}/?error=${encodeURIComponent((e as Error).message)}`);}
}
