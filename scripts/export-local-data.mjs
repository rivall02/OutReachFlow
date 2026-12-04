import Database from 'better-sqlite3';
import fs from 'node:fs/promises';
import path from 'node:path';

const root=process.cwd();
const source=new Database(path.join(root,'data','outreachflow.db'),{readonly:true,fileMustExist:true});
try {
  const active=source.prepare("SELECT COUNT(*) AS n FROM batches WHERE state='running'").get().n;
  if(active) throw new Error('Jeda atau selesaikan batch yang berjalan sebelum ekspor.');
  const folder=path.join(root,'deploy-export',new Date().toISOString().replace(/[:.]/g,'-'));
  await fs.mkdir(folder,{recursive:true});
  await source.backup(path.join(folder,'outreachflow.db'));
  for(const name of ['uploads','evidence']) await fs.cp(path.join(root,name),path.join(folder,name),{recursive:true});
  console.log(`Ekspor selesai: ${folder}`);
} finally {source.close();}
