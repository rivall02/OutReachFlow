import PostalMime from 'postal-mime';
import {planSheetPlacement} from '../lib/sheet-layout';
import type {Batch,Recipient,Settings} from './model';

const enc=new TextEncoder();
export class GoogleApiError extends Error{constructor(message:string,public status:number){super(message);}}
export async function api<T>(token:string,url:string,init:RequestInit={}):Promise<T>{
  const response=await fetch(url,{...init,headers:{Authorization:`Bearer ${token}`,...init.headers}});
  if(!response.ok){let detail='';try{const body=await response.json();detail=body.error?.message||'';}catch{detail='';}throw new GoogleApiError(detail||`Google API mengembalikan HTTP ${response.status}.`,response.status);}
  if(response.status===204)return undefined as T;
  return response.json() as Promise<T>;
}
export function fromBase64Url(value:string):Uint8Array{const binary=atob(value.replace(/-/g,'+').replace(/_/g,'/'));return Uint8Array.from(binary,char=>char.charCodeAt(0));}
export function toBase64(bytes:Uint8Array):string{let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(binary);}
export function toBase64Url(bytes:Uint8Array):string{return toBase64(bytes).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');}
const b64text=(value:string)=>toBase64(enc.encode(value));
const fold=(value:string)=>value.match(/.{1,76}/g)?.join('\r\n')||'';
const normalize=(value:string)=>value.replace(/\s+/g,' ').trim();
const safeHeader=(value:string)=>value.replace(/[\r\n]/g,' ').trim();

export async function composeMime(batch:Batch,row:Recipient,sender:string):Promise<Uint8Array>{
  if(!row.email || !batch.attachments.length)throw new Error('Penerima atau lampiran belum lengkap.');
  const boundary=`outreachflow-${crypto.randomUUID()}`;
  const messageId=`<${row.id}.${batch.id}@outreachflow.local>`;
  const lines=[`From: <${safeHeader(sender)}>`,`To: <${safeHeader(row.email)}>`,`Subject: =?UTF-8?B?${b64text(batch.subject)}?=`,`Date: ${new Date().toUTCString()}`,`Message-ID: ${messageId}`,'MIME-Version: 1.0',`Content-Type: multipart/mixed; boundary="${boundary}"`,'',`--${boundary}`,'Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',fold(b64text(batch.body.replace(/\r?\n/g,'\r\n'))),''];
  for(const attachment of batch.attachments){
    const name=safeHeader(attachment.name);
    const bytes=new Uint8Array(await attachment.blob.arrayBuffer());
    lines.push(`--${boundary}`,`Content-Type: ${attachment.type}; name*=UTF-8''${encodeURIComponent(name)}`,`Content-Disposition: attachment; filename*=UTF-8''${encodeURIComponent(name)}`,'Content-Transfer-Encoding: base64','',fold(toBase64(bytes)),'');
  }
  lines.push(`--${boundary}--`,'');
  return enc.encode(lines.join('\r\n'));
}

export async function gmailProfile(token:string){return api<{emailAddress:string}>(token,'https://gmail.googleapis.com/gmail/v1/users/me/profile');}
export async function sendMessage(token:string,mime:Uint8Array){return api<{id:string;threadId:string}>(token,'https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({raw:toBase64Url(mime)})});}

export type Verified={gmailMessageId:string;rfcMessageId:string;sender:string;recipient:string;subject:string;text:string;attachments:string[];sentAt:string;eml:Blob};
export async function verifySent(token:string,batch:Batch,row:Recipient,sender:string):Promise<Verified>{
  if(!row.messageId)throw new Error('Gmail message ID belum tersedia.');
  const result=await api<{id:string;raw:string;labelIds:string[];internalDate:string}>(token,`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(row.messageId)}?format=raw`);
  if(!result.labelIds?.includes('SENT')||!result.raw)throw new Error('Pesan asli belum terverifikasi di Gmail Sent.');
  const bytes=fromBase64Url(result.raw);
  const parsed=await PostalMime.parse(bytes);
  const recipients=(parsed.to||[]).flatMap(item=>item.group||('address' in item?[item]:[]));
  const from=parsed.from && 'address' in parsed.from?parsed.from.address||'':'';
  const recipient=recipients[0]?.address||'';
  if(recipients.length!==1||recipient.toLowerCase()!==row.email.toLowerCase()||from.toLowerCase()!==sender.toLowerCase()||parsed.subject!==batch.subject)throw new Error('Pengirim, penerima, atau subjek pesan Gmail tidak cocok.');
  if(!normalize(parsed.text||'').includes(normalize(batch.body)))throw new Error('Isi pesan Gmail berbeda dari snapshot batch.');
  const attached=parsed.attachments.map(item=>item.filename||'');
  if(!batch.attachments.every(file=>attached.includes(file.name)))throw new Error('Lampiran Gmail berbeda dari snapshot batch.');
  return {gmailMessageId:result.id,rfcMessageId:parsed.messageId||'',sender:from,recipient,subject:parsed.subject||'',text:parsed.text||'',attachments:attached,sentAt:new Date(Number(result.internalDate)).toISOString(),eml:new Blob([bytes.buffer as ArrayBuffer],{type:'message/rfc822'})};
}

export async function findSentByRfcId(token:string,batch:Batch,row:Recipient,sender:string):Promise<{id:string;threadId:string}|null>{
  const id=`${row.id}.${batch.id}@outreachflow.local`;
  const found=await api<{messages?:{id:string;threadId:string}[]}>(token,`https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(`in:sent rfc822msgid:${id}`)}&maxResults=10`);
  if(!found.messages?.length)return null;
  if(found.messages.length!==1)throw new Error('Beberapa pesan cocok di Gmail Sent. Periksa secara manual.');
  const candidate={...row,messageId:found.messages[0].id};
  await verifySent(token,batch,candidate,sender);
  return found.messages[0];
}

export async function validateTargets(token:string,settings:Settings){
  const folder=await api<{id:string;mimeType:string;capabilities?:{canAddChildren:boolean}}>(token,`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(settings.folderId)}?fields=id,mimeType,capabilities(canAddChildren)`);
  if(folder.mimeType!=='application/vnd.google-apps.folder'||!folder.capabilities?.canAddChildren)throw new Error('Folder Drive tidak dapat ditulisi.');
  const sheet=await api<{sheets?:{properties:{title:string}}[]}>(token,`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(settings.sheetId)}?fields=sheets(properties(title))`);
  if(!sheet.sheets?.some(item=>item.properties.title===settings.sheetTab))throw new Error('Tab Google Sheets tidak ditemukan.');
}

export async function uploadPng(token:string,batch:Batch,row:Recipient,png:Blob,pendingId:string){
  try{const existing=await api<{id:string;webViewLink:string;parents:string[]}>(token,`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(pendingId)}?fields=id,webViewLink,parents`);if(!existing.parents?.includes(batch.settings.folderId))throw new Error('File Drive ditemukan di folder lain.');return {id:existing.id,url:existing.webViewLink||`https://drive.google.com/file/d/${existing.id}/view`};}catch(error){if(!(error instanceof GoogleApiError&&error.status===404))throw error;}
  const boundary=`outreachflow-${crypto.randomUUID()}`;
  const metadata=JSON.stringify({id:pendingId,name:`${row.name.replace(/[^a-zA-Z0-9 _-]/g,'').slice(0,70)||'Bukti'}-${row.id.slice(0,8)}.png`,parents:[batch.settings.folderId]});
  const body=new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: image/png\r\n\r\n`,png,`\r\n--${boundary}--`]);
  const uploaded=await api<{id:string;webViewLink:string}>(token,'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink',{method:'POST',headers:{'Content-Type':`multipart/related; boundary=${boundary}`},body});
  return {id:uploaded.id,url:uploaded.webViewLink||`https://drive.google.com/file/d/${uploaded.id}/view`};
}
export async function reserveDriveId(token:string){const result=await api<{ids:string[]}>(token,'https://www.googleapis.com/drive/v3/files/generateIds?count=1&space=drive&type=files');if(!result.ids?.[0])throw new Error('Drive tidak memberi ID file.');return result.ids[0];}

const index=(value:string)=>value.split('').reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)-1;
export async function reportSheet(token:string,batch:Batch,row:Recipient):Promise<number>{
  const s=batch.settings;if(!row.driveUrl)throw new Error('Tautan Drive belum tersedia.');
  const tab=`'${s.sheetTab.replace(/'/g,"''")}'`,nameIndex=index(s.nameColumn),linkIndex=index(s.linkColumn),last=Math.max(nameIndex,linkIndex);if(last<0||last>18277)throw new Error('Kolom Sheets tidak valid.');
  const end=last>701?(nameIndex>=linkIndex?s.nameColumn:s.linkColumn):'ZZ';
  const read=async(range:string)=>api<{values?:string[][]}>(token,`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(s.sheetId)}/values/${encodeURIComponent(range)}`);
  const rows=(await read(`${tab}!A:${end}`)).values||[];
  const placement=planSheetPlacement(rows,s.startRow,nameIndex,linkIndex,row.name);
  if(placement.linkValue&&placement.linkValue!==row.driveUrl)throw new Error('Baris instansi sudah mempunyai tautan bukti berbeda.');
  const target=`${tab}!A${placement.rowNumber}:${end}${placement.rowNumber}`;
  const before=(await read(target)).values?.[0]||[];
  if(placement.kind==='new'&&before.some(value=>String(value).trim()))throw new Error('Baris tujuan Sheets berubah. Coba lagi.');
  if(placement.kind==='existing'&&String(before[nameIndex]||'').trim().toLowerCase()!==row.name.trim().toLowerCase())throw new Error('Nama instansi di Sheets berubah.');
  if(placement.kind==='new'){
    const meta=await api<{sheets?:{properties:{title:string;sheetId:number;gridProperties:{rowCount:number}}}[]}>(token,`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(s.sheetId)}?fields=sheets(properties(sheetId,title,gridProperties(rowCount)))`);
    const props=meta.sheets?.find(item=>item.properties.title===s.sheetTab)?.properties;
    if(!props)throw new Error('Tab Sheets tidak ditemukan.');
    if(placement.rowNumber>props.gridProperties.rowCount)await api(token,`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(s.sheetId)}:batchUpdate`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requests:[{appendDimension:{sheetId:props.sheetId,dimension:'ROWS',length:placement.rowNumber-props.gridProperties.rowCount}}]})});
  }
  if(!placement.linkValue){const values=placement.kind==='new'?Array(last+1).fill(''):[];if(placement.kind==='new'){values[nameIndex]=row.name;values[linkIndex]=row.driveUrl;}
    const range=placement.kind==='new'?`${tab}!A${placement.rowNumber}`:`${tab}!${s.linkColumn}${placement.rowNumber}`;
    await api(token,`https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(s.sheetId)}/values/${encodeURIComponent(range)}?valueInputOption=RAW`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({values:[placement.kind==='new'?values:[row.driveUrl]]})});
  }
  const after=(await read(target)).values?.[0]||[];
  if(after[nameIndex]!==row.name||after[linkIndex]!==row.driveUrl)throw new Error('Verifikasi baris Sheets gagal.');
  return placement.rowNumber;
}
