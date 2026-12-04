import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

if(process.env.ALLOW_DATA_REBASE!=='yes') throw new Error('Set ALLOW_DATA_REBASE=yes untuk migrasi path sekali saja.');
const root=process.cwd();
const database=new Database(path.join(root,'data','outreachflow.db'),{fileMustExist:true});
database.pragma('foreign_keys = ON');
try {
  if(database.prepare("SELECT COUNT(*) AS n FROM batches WHERE state='running'").get().n) throw new Error('Batch masih berjalan. Hentikan worker dan jeda batch sebelum migrasi.');
  const attachments=database.prepare('SELECT attachments.id,attachments.batch_id,batches.user_id,attachments.storage_path FROM attachments JOIN batches ON batches.id=attachments.batch_id').all();
  const evidence=database.prepare('SELECT institutions.id,institutions.batch_id,batches.user_id,institutions.source_eml_path,institutions.source_pdf_path,institutions.screenshot_path FROM institutions JOIN batches ON batches.id=institutions.batch_id').all();
  const updates=[];
  for(const row of attachments) {
    const next=path.join(root,'uploads',row.user_id,row.batch_id,row.id);
    if(!fs.existsSync(next)) throw new Error(`Berkas lampiran tidak ditemukan: ${row.id}`);
    updates.push({table:'attachments',id:row.id,column:'storage_path',next});
  }
  for(const row of evidence) for(const column of ['source_eml_path','source_pdf_path','screenshot_path']) {
    if(!row[column]) continue;
    const name=path.win32.basename(row[column]);
    const next=path.join(root,'evidence',row.user_id,row.batch_id,name);
    if(!fs.existsSync(next)) throw new Error(`Berkas bukti tidak ditemukan: ${row.id}/${column}`);
    updates.push({table:'institutions',id:row.id,column,next});
  }
  database.transaction(()=>{
    for(const {table,id,column,next} of updates) database.prepare(`UPDATE ${table} SET ${column}=? WHERE id=?`).run(next,id);
    database.prepare('UPDATE worker SET owner=NULL,heartbeat=NULL WHERE id=1').run();
  })();
  if(database.pragma('integrity_check')[0]?.integrity_check!=='ok'||database.pragma('foreign_key_check').length) throw new Error('Integritas database gagal setelah migrasi.');
  console.log(`Path berkas diverifikasi dan disesuaikan: ${updates.length}`);
} finally {database.close();}
