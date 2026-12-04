import { describe,expect,it } from 'vitest';
import { mkdtempSync,mkdirSync,writeFileSync,rmSync,readdirSync,readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import Database from 'better-sqlite3';

describe('migrasi path data lokal ke server',()=>{
  it('mengekspor snapshot SQLite dan berkas tanpa mengubah sumber',()=>{
    const root=mkdtempSync(path.join(tmpdir(),'outreachflow-export-'));
    const script=path.join(process.cwd(),'scripts','export-local-data.mjs');
    try {
      mkdirSync(path.join(root,'data'));
      mkdirSync(path.join(root,'uploads'));
      mkdirSync(path.join(root,'evidence'));
      const db=new Database(path.join(root,'data','outreachflow.db'));
      db.exec("CREATE TABLE batches(id TEXT PRIMARY KEY,state TEXT); INSERT INTO batches VALUES('b','finished')");
      writeFileSync(path.join(root,'uploads','flyer.png'),'flyer');
      writeFileSync(path.join(root,'evidence','message.eml'),'message');
      const result=spawnSync(process.execPath,[script],{cwd:root,encoding:'utf8'});
      expect(result.status,result.stderr).toBe(0);
      const folder=path.join(root,'deploy-export',readdirSync(path.join(root,'deploy-export'))[0]);
      const copy=new Database(path.join(folder,'outreachflow.db'),{readonly:true});
      expect(copy.prepare('SELECT id FROM batches').get()).toEqual({id:'b'});
      copy.close();
      expect(readFileSync(path.join(folder,'uploads','flyer.png'),'utf8')).toBe('flyer');
      expect(readFileSync(path.join(folder,'evidence','message.eml'),'utf8')).toBe('message');
      expect(readFileSync(path.join(root,'uploads','flyer.png'),'utf8')).toBe('flyer');
      db.close();
    } finally {rmSync(root,{recursive:true,force:true});}
  });
  it('memverifikasi seluruh berkas sebelum mengubah path SQLite',()=>{
    const root=mkdtempSync(path.join(tmpdir(),'outreachflow-deploy-'));
    const script=path.join(process.cwd(),'scripts','rebase-storage-paths.mjs');
    try {
      mkdirSync(path.join(root,'data'));
      const db=new Database(path.join(root,'data','outreachflow.db'));
      db.exec("CREATE TABLE batches(id TEXT PRIMARY KEY,user_id TEXT,state TEXT); CREATE TABLE attachments(id TEXT PRIMARY KEY,batch_id TEXT,storage_path TEXT); CREATE TABLE institutions(id TEXT PRIMARY KEY,batch_id TEXT,source_eml_path TEXT,source_pdf_path TEXT,screenshot_path TEXT); CREATE TABLE worker(id INTEGER PRIMARY KEY,owner TEXT,heartbeat TEXT); INSERT INTO worker VALUES(1,'old-worker','2026-12-04 00:00:00');");
      db.prepare("INSERT INTO batches VALUES('batch','user','finished')").run();
      db.prepare("INSERT INTO attachments VALUES('flyer','batch',?)").run('C:\\old\\uploads\\user\\batch\\flyer');
      db.prepare("INSERT INTO institutions VALUES('row','batch',?,NULL,?)").run('C:\\old\\evidence\\user\\batch\\message.eml','C:\\old\\evidence\\user\\batch\\evidence.png');
      mkdirSync(path.join(root,'uploads','user','batch'),{recursive:true});
      mkdirSync(path.join(root,'evidence','user','batch'),{recursive:true});
      writeFileSync(path.join(root,'uploads','user','batch','flyer'),'flyer');
      writeFileSync(path.join(root,'evidence','user','batch','message.eml'),'eml');
      const run=()=>spawnSync(process.execPath,[script],{cwd:root,encoding:'utf8',env:{...process.env,ALLOW_DATA_REBASE:'yes'}});
      const missing=run();
      expect(missing.status).not.toBe(0);
      expect(db.prepare("SELECT storage_path FROM attachments WHERE id='flyer'").get()).toEqual({storage_path:'C:\\old\\uploads\\user\\batch\\flyer'});
      writeFileSync(path.join(root,'evidence','user','batch','evidence.png'),'png');
      const migrated=run();
      expect(migrated.status,migrated.stderr).toBe(0);
      expect(db.prepare("SELECT storage_path FROM attachments WHERE id='flyer'").get()).toEqual({storage_path:path.join(root,'uploads','user','batch','flyer')});
      expect(db.prepare("SELECT source_eml_path,screenshot_path FROM institutions WHERE id='row'").get()).toEqual({source_eml_path:path.join(root,'evidence','user','batch','message.eml'),screenshot_path:path.join(root,'evidence','user','batch','evidence.png')});
      expect(db.prepare('SELECT owner,heartbeat FROM worker WHERE id=1').get()).toEqual({owner:null,heartbeat:null});
      db.close();
    } finally {rmSync(root,{recursive:true,force:true});}
  });
});
