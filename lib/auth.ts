import { cookies } from 'next/headers';
import { createCipheriv, createDecipheriv, randomBytes, createHash } from 'node:crypto';
import { google } from 'googleapis';
import { db } from './db';
import { googleAccountAllowed } from './access';

export const scopes = ['openid','email','profile','https://www.googleapis.com/auth/gmail.send','https://www.googleapis.com/auth/gmail.readonly','https://www.googleapis.com/auth/drive','https://www.googleapis.com/auth/spreadsheets'];
export function oauth() {
  if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) throw new Error('Google OAuth belum dikonfigurasi. Isi GOOGLE_CLIENT_ID dan GOOGLE_CLIENT_SECRET.');
  return new google.auth.OAuth2(process.env.GOOGLE_CLIENT_ID,process.env.GOOGLE_CLIENT_SECRET,`${process.env.APP_URL || 'http://localhost:3000'}/api/auth/callback`);
}
function key() {
  const value=process.env.APP_ENCRYPTION_KEY;
  if (!value || value.length < 32) throw new Error('APP_ENCRYPTION_KEY harus berisi minimal 32 karakter.');
  return createHash('sha256').update(value).digest();
}
export function encrypt(value:unknown) {
  const iv=randomBytes(12), cipher=createCipheriv('aes-256-gcm',key(),iv);
  const data=Buffer.concat([cipher.update(JSON.stringify(value)),cipher.final()]);
  return Buffer.concat([iv,cipher.getAuthTag(),data]).toString('base64url');
}
export function decrypt<T>(value:string):T {
  const data=Buffer.from(value,'base64url');
  const decipher=createDecipheriv('aes-256-gcm',key(),data.subarray(0,12));
  decipher.setAuthTag(data.subarray(12,28));
  return JSON.parse(Buffer.concat([decipher.update(data.subarray(28)),decipher.final()]).toString()) as T;
}
export async function currentUser() {
  const token=(await cookies()).get('of_session')?.value;
  if (!token) return null;
  const user=db.prepare('SELECT users.id,users.email,users.name,users.token_cipher FROM sessions JOIN users ON users.id=sessions.user_id WHERE sessions.id=? AND sessions.expires_at > CURRENT_TIMESTAMP').get(token) as {id:string;email:string;name:string;token_cipher:string}|undefined;
  if(!user) return null;
  if(!googleAccountAllowed(user.email,process.env.NODE_ENV,process.env.ALLOWED_GOOGLE_EMAILS)) return null;
  return user;
}
export async function googleClient(user:{id:string;token_cipher:string}) {
  if (!user.token_cipher) throw new Error('Otorisasi Google belum lengkap. Hubungkan ulang akun.');
  const client=oauth();
  client.setCredentials(decrypt(user.token_cipher));
  client.on('tokens',tokens=>{
    const old=decrypt<Record<string,unknown>>(user.token_cipher);
    const cipher=encrypt({...old,...tokens});
    db.prepare('UPDATE users SET token_cipher=? WHERE id=?').run(cipher,user.id);
    user.token_cipher=cipher;
  });
  return client;
}
