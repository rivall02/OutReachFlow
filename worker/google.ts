import { google } from 'googleapis';
import nodemailer from 'nodemailer';
import fs from 'node:fs';
import { simpleParser } from 'mailparser';
import { googleClient } from '../lib/auth';
import { db, type Batch, type Institution } from '../lib/db';

type User={id:string;email:string;token_cipher:string};
export type VerifiedSentMessage={gmailMessageId:string;rfcMessageId:string;sender:string;recipient:string;subject:string;sentAt:Date;html:string;text:string;attachments:string[]};
export class PreSendError extends Error {}
export async function composeRaw(batch:Batch,row:Institution,userEmail:string,files:{original_name:string;storage_path:string;mime:string}[]) {
  if(!row.email) throw new Error('Penerima belum dipilih.');
  if(!files.length) throw new Error('Flyer/lampiran tidak tersedia.');
  const messageId=`<${row.id}.${batch.id}@outreachflow.local>`;
  return new Promise<string>((resolve,reject)=>{
    const mail={from:userEmail,to:row.email!,subject:batch.subject,text:batch.body_text,html:batch.body_html,messageId,attachments:files.map(f=>({filename:f.original_name,content:fs.createReadStream(f.storage_path),contentType:f.mime}))};
    nodemailer.createTransport({streamTransport:true,buffer:true}).sendMail(mail,(err,info)=>err?reject(err):resolve((info.message as Buffer).toString('base64url')));
  });
}
export async function getUser(batch:Batch):Promise<User> {
  const user=db.prepare('SELECT id,email,token_cipher FROM users WHERE id=?').get(batch.user_id) as User|undefined;
  if(!user) throw new Error('Akun pengirim tidak ditemukan.');
  return user;
}
export async function sendOne(batch:Batch,row:Institution) {
  let user:User, gmail:ReturnType<typeof google.gmail>, raw:string;
  try {
    user=await getUser(batch);
    const client=await googleClient(user);
    gmail=google.gmail({version:'v1',auth:client});
    const profile=await gmail.users.getProfile({userId:'me'});
    if(profile.data.emailAddress?.toLowerCase()!==user.email.toLowerCase()) throw new Error('Identitas Gmail API tidak cocok dengan akun login.');
    const files=db.prepare('SELECT * FROM attachments WHERE batch_id=?').all(batch.id) as {original_name:string;storage_path:string;mime:string}[];
    raw=await composeRaw(batch,row,user.email,files);
  } catch(e) {throw new PreSendError((e as Error).message);}
  return gmail.users.messages.send({userId:'me',requestBody:{raw}});
}
export async function verifySent(batch:Batch,row:Institution) {
  if(!row.message_id) throw new Error('Gmail message ID tidak tersedia.');
  const client=await googleClient(await getUser(batch));
  const gmail=google.gmail({version:'v1',auth:client});
  const response=await gmail.users.messages.get({userId:'me',id:row.message_id,format:'raw'});
  if(!response.data.labelIds?.includes('SENT')) throw new Error('Pesan belum ditemukan dalam Gmail Sent.');
  if(!response.data.raw) throw new Error('Gmail tidak mengembalikan MIME pesan terkirim.');
  const parsed=await simpleParser(Buffer.from(response.data.raw,'base64url'));
  const recipients=Array.isArray(parsed.to)?parsed.to.flatMap(x=>x.value):parsed.to?.value||[];
  const sender=parsed.from?.value||[];
  if(recipients.length!==1 || recipients[0].address?.toLowerCase()!==row.email?.toLowerCase() || sender.length!==1 || sender[0].address?.toLowerCase()!==(await getUser(batch)).email.toLowerCase() || parsed.subject!==batch.subject) throw new Error('Pengirim, penerima, atau subjek Gmail tidak cocok.');
  const normalize=(value:string)=>value.replace(/\s+/g,' ').trim();
  if(!normalize(parsed.text||'').includes(normalize(batch.body_text))) throw new Error('Isi pesan Gmail tidak cocok dengan snapshot batch.');
  const expected=(db.prepare('SELECT original_name FROM attachments WHERE batch_id=?').all(batch.id) as {original_name:string}[]).map(x=>x.original_name);
  if(!expected.every(name=>parsed.attachments.some(file=>file.filename===name))) throw new Error('Lampiran Gmail tidak cocok dengan snapshot batch.');
  const sentAt=response.data.internalDate?new Date(Number(response.data.internalDate)):parsed.date||new Date();
  if(Number.isNaN(sentAt.getTime())) throw new Error('Tanggal kirim Gmail tidak valid.');
  return {gmailMessageId:row.message_id,rfcMessageId:parsed.messageId||'',sender:sender[0].address!,recipient:recipients[0].address!,subject:parsed.subject||'',sentAt,html:typeof parsed.html==='string'?parsed.html:'',text:parsed.text||'',attachments:parsed.attachments.map(file=>file.filename||'lampiran')} satisfies VerifiedSentMessage;
}
export async function uploadEvidence(batch:Batch,row:Institution) {
  if(!batch.folder_id||!row.screenshot_path) throw new Error('Folder atau bukti PNG tidak tersedia.');
  const client=await googleClient(await getUser(batch));
  const drive=google.drive({version:'v3',auth:client});
  const name=row.screenshot_path.split(/[\\/]/).pop()!;
  let fileId=row.drive_pending_id;
  if(!fileId) {
    const generated=await drive.files.generateIds({count:1,space:'drive',type:'files'});
    fileId=generated.data.ids?.[0]||null;
    if(!fileId) throw new Error('Drive tidak mengembalikan ID upload.');
    db.prepare('UPDATE institutions SET drive_pending_id=? WHERE id=? AND drive_pending_id IS NULL').run(fileId,row.id);
    fileId=(db.prepare('SELECT drive_pending_id FROM institutions WHERE id=?').get(row.id) as {drive_pending_id:string}).drive_pending_id;
  }
  async function existing() {
    const result=await drive.files.get({fileId:fileId!,fields:'id,webViewLink,parents'});
    if(!result.data.parents?.includes(batch.folder_id!)) throw new Error('File Drive ditemukan di folder yang berbeda.');
    return {id:fileId!,url:result.data.webViewLink||`https://drive.google.com/file/d/${fileId}/view`};
  }
  try {return await existing();} catch(e) {if((e as {code?:number}).code!==404) throw e;}
  try {
    const response=await drive.files.create({requestBody:{id:fileId,name,parents:[batch.folder_id]},media:{mimeType:'image/png',body:fs.createReadStream(row.screenshot_path)},fields:'id,webViewLink'});
    if(!response.data.id) throw new Error('Drive tidak mengembalikan file ID.');
    return {id:response.data.id,url:response.data.webViewLink||`https://drive.google.com/file/d/${response.data.id}/view`};
  } catch(e) {if((e as {code?:number}).code===409) return existing();throw e;}
}
export async function reportEvidence(batch:Batch,row:Institution) {
  if(!batch.sheet_id||!batch.sheet_tab||!row.drive_url||!batch.name_column||!batch.link_column) throw new Error('Konfigurasi Sheets belum lengkap.');
  const client=await googleClient(await getUser(batch));
  const sheets=google.sheets({version:'v4',auth:client});
  const tab=`'${batch.sheet_tab.replace(/'/g,"''")}'`;
  const range=`${tab}!A:ZZ`;
  const existing=await sheets.spreadsheets.values.get({spreadsheetId:batch.sheet_id,range});
  const col=(s:string)=>s.split('').reduce((v,c)=>v*26+c.charCodeAt(0)-64,0)-1;
  const nameIndex=col(batch.name_column),linkIndex=col(batch.link_column);
  const rows=existing.data.values||[];
  const matches=rows.map((values,index)=>({values,index})).filter(({values})=>String(values[nameIndex]||'').trim().toLowerCase()===row.name.trim().toLowerCase());
  if(matches.length>1) throw new Error('Beberapa baris spreadsheet cocok; perlu pemeriksaan manual.');
  if(matches.length===1) {
    const match=matches[0];
    const old=String(match.values[linkIndex]||'');
    if(old && old!==row.drive_url) throw new Error('Link bukti yang sudah ada berbeda; tidak ditimpa.');
    if(!old) await sheets.spreadsheets.values.update({spreadsheetId:batch.sheet_id,range:`${tab}!${batch.link_column}${match.index+1}`,valueInputOption:'RAW',requestBody:{values:[[row.drive_url]]}});
    const read=await sheets.spreadsheets.values.get({spreadsheetId:batch.sheet_id,range:`${tab}!A${match.index+1}:ZZ${match.index+1}`});
    const saved=read.data.values?.[0]||[];
    if(saved[nameIndex]!==row.name||saved[linkIndex]!==row.drive_url) throw new Error('Verifikasi baris spreadsheet gagal.');
    return `${match.index+1}`;
  }
  const values=Array(Math.max(nameIndex,linkIndex)+1).fill('');
  values[nameIndex]=row.name;values[linkIndex]=row.drive_url;
  const append=await sheets.spreadsheets.values.append({spreadsheetId:batch.sheet_id,range,valueInputOption:'RAW',insertDataOption:'INSERT_ROWS',requestBody:{values:[values]}});
  const match=append.data.updates?.updatedRange?.match(/(\d+)$/);
  if(!match) throw new Error('Sheets tidak mengembalikan nomor baris.');
  const read=await sheets.spreadsheets.values.get({spreadsheetId:batch.sheet_id,range:`${tab}!A${match[1]}:ZZ${match[1]}`});
  const saved=read.data.values?.[0]||[];
  if(saved[nameIndex]!==row.name||saved[linkIndex]!==row.drive_url) throw new Error('Verifikasi tulis spreadsheet gagal.');
  return match[1];
}
