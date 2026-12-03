import { chromium, type BrowserContext } from 'playwright';
import path from 'node:path';
import fs from 'node:fs/promises';
import { safeFilename } from '../lib/validation';
import type { Batch, Institution } from '../lib/db';

const profile=path.join(process.cwd(),'browser-profile');
export async function openGmailLogin() {
  const context=await chromium.launchPersistentContext(profile,{headless:false,channel:'chrome',viewport:{width:1440,height:1000}});
  const page=context.pages()[0]||await context.newPage();
  await page.goto('https://mail.google.com/mail/u/0/#sent');
  console.log('Masuk ke Gmail secara manual pada browser yang terbuka. Tutup browser setelah Gmail siap.');
  await new Promise<void>(resolve=>context.on('close',()=>resolve()));
}
async function accountMatches(context:BrowserContext,email:string) {
  const page=context.pages()[0]||await context.newPage();
  await page.goto('https://mail.google.com/mail/u/0/#sent',{waitUntil:'domcontentloaded'});
  await page.waitForTimeout(3000);
  const labels=await page.locator('[aria-label]').evaluateAll(nodes=>nodes.map(n=>n.getAttribute('aria-label')||'').filter(Boolean));
  if(!labels.some(label=>label.toLowerCase().includes(email.toLowerCase()))) throw new Error('Akun Gmail browser tidak cocok atau sesi habis. Jalankan npm run browser:login dan masuk dengan akun pengirim.');
  return page;
}
export async function verifyBrowserAccount(email:string) {
  const context=await chromium.launchPersistentContext(profile,{headless:true,channel:'chrome',viewport:{width:1440,height:1000}});
  try {await accountMatches(context,email);} finally {await context.close();}
}
export async function captureGmail(batch:Batch,row:Institution,rfcMessageId:string,userEmail:string) {
  const context=await chromium.launchPersistentContext(profile,{headless:true,channel:'chrome',viewport:{width:1440,height:1000},deviceScaleFactor:1});
  try {
    const page=await accountMatches(context,userEmail);
    const query=`in:sent rfc822msgid:${rfcMessageId.replace(/[<>]/g,'')}`;
    await page.goto(`https://mail.google.com/mail/u/0/#search/${encodeURIComponent(query)}`,{waitUntil:'domcontentloaded'});
    await page.waitForTimeout(3000);
    const subject=page.getByText(batch.subject,{exact:true}).first();
    await subject.waitFor({timeout:15000});
    await subject.click();
    await page.waitForTimeout(1500);
    const body=await page.locator('body').innerText();
    if(!body.includes(batch.subject) || !body.toLowerCase().includes(row.email!.toLowerCase())) throw new Error('Gmail browser tidak menampilkan subjek atau penerima yang benar.');
    const attachment=dbAttachmentNames(batch.id);
    if(!attachment.every(name=>body.includes(name))) throw new Error('Lampiran tidak terlihat pada pesan Gmail.');
    const message=page.locator('[role="main"]').first();
    await message.waitFor();
    const outDir=path.join(process.cwd(),'evidence',batch.user_id,batch.id);
    await fs.mkdir(outDir,{recursive:true});
    const outPath=path.join(outDir,`${safeFilename(row.name)}-${row.id.slice(0,8)}.png`);
    await message.screenshot({path:outPath,animations:'disabled',timeout:20000});
    return outPath;
  } finally {await context.close();}
}
import { db } from '../lib/db';
function dbAttachmentNames(batchId:string) {return (db.prepare('SELECT original_name FROM attachments WHERE batch_id=?').all(batchId) as {original_name:string}[]).map(x=>x.original_name);}
