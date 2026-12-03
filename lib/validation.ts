import { z } from 'zod';
export const institutionInput=z.object({name:z.string().trim().min(2).max(200),social:z.string().trim().min(2).max(300),website:z.string().trim().max(500).optional().default(''),email:z.union([z.email(),z.literal('')]).optional().default('')});
export const batchInput=z.object({name:z.string().trim().max(200).optional().default(''),notes:z.string().max(2000).optional().default(''),subject:z.string().trim().min(1).max(500),bodyHtml:z.string().min(1).max(100000),bodyText:z.string().min(1).max(100000),mode:z.enum(['live','dry-run']).default('live'),institutions:z.array(institutionInput).min(1).max(1000)});
export function googleId(value:string,kind:'folders'|'spreadsheets') {
  const re=kind==='folders' ? /\/folders\/([a-zA-Z0-9_-]+)/ : /\/spreadsheets\/d\/([a-zA-Z0-9_-]+)/;
  const match=value.match(re);
  if (match) return match[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(value)) return value;
  throw new Error(`URL ${kind==='folders'?'folder Drive':'spreadsheet'} tidak valid.`);
}
export function safeFilename(name:string) { return name.normalize('NFKC').replace(/[<>:"/\\|?*\x00-\x1f]/g,'').replace(/\.+$/,'').trim().slice(0,100)||'institution'; }
