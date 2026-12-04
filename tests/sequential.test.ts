import { describe,it,expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import Database from 'better-sqlite3';

describe('sequential dry run',()=>{
  it('processes one institution per worker claim without creating evidence',()=>{
    const dir=mkdtempSync(path.join(tmpdir(),'outreachflow-test-'));
    try {
      const cli=path.join(process.cwd(),'node_modules','tsx','dist','cli.mjs');
      const worker=path.join(process.cwd(),'worker','index.ts');
      const first=spawnSync(process.execPath,[cli,worker,'--once'],{cwd:dir,encoding:'utf8'});
      expect(first.status,first.stderr).toBe(0);
      const db=new Database(path.join(dir,'data','outreachflow.db'));
      db.prepare("INSERT INTO users(id,email,name) VALUES('u','test@example.com','Test')").run();
      db.prepare("INSERT INTO batches(id,user_id,name,subject,body_html,body_text,state,mode) VALUES('b','u','Test batch','Subject','<p>Body</p>','Body','running','dry-run')").run();
      for(const i of [1,2,3]) db.prepare("INSERT INTO institutions(id,batch_id,name,social,email,approved,status) VALUES(?,?,?,?,?,1,'queued')").run(`i${i}`,'b',`Institution ${i}`,`@institution${i}`,`test${i}@example.com`);
      for(const i of [1,2,3]) {
        const result=spawnSync(process.execPath,[cli,worker,'--once'],{cwd:dir,encoding:'utf8'});
        expect(result.status,result.stderr).toBe(0);
        const rows=db.prepare('SELECT id,status,message_id,screenshot_path,drive_file_id,sheet_row FROM institutions ORDER BY id').all() as {id:string;status:string;message_id:string|null;screenshot_path:string|null;drive_file_id:string|null;sheet_row:string|null}[];
        expect(rows.filter(x=>x.status==='dry_run_complete')).toHaveLength(i);
        expect(rows.every(x=>!x.message_id&&!x.screenshot_path&&!x.drive_file_id&&!x.sheet_row)).toBe(true);
      }
      db.close();
    } finally {rmSync(dir,{recursive:true,force:true});}
  },90000);
  it('does not resend an institution that already has a Gmail message ID',()=>{
    const dir=mkdtempSync(path.join(tmpdir(),'outreachflow-recovery-'));
    try {
      const cli=path.join(process.cwd(),'node_modules','tsx','dist','cli.mjs');
      const worker=path.join(process.cwd(),'worker','index.ts');
      expect(spawnSync(process.execPath,[cli,worker,'--once'],{cwd:dir,encoding:'utf8'}).status).toBe(0);
      const db=new Database(path.join(dir,'data','outreachflow.db'));
      db.prepare("INSERT INTO users(id,email,name) VALUES('u','test@example.com','Test')").run();
      db.prepare("INSERT INTO batches(id,user_id,name,subject,body_html,body_text,state,mode) VALUES('b','u','Test batch','Subject','<p>Body</p>','Body','running','live')").run();
      db.prepare("INSERT INTO institutions(id,batch_id,name,social,email,approved,status,message_id) VALUES('i','b','Institution','@institution','test@example.com',1,'email_sent','already-sent')").run();
      const result=spawnSync(process.execPath,[cli,worker,'--once'],{cwd:dir,encoding:'utf8'});
      expect(result.status,result.stderr).toBe(0);
      const row=db.prepare("SELECT status,message_id FROM institutions WHERE id='i'").get() as {status:string;message_id:string};
      expect(row.message_id).toBe('already-sent');
      expect(row.status).toBe('failed');
      db.close();
    } finally {rmSync(dir,{recursive:true,force:true});}
  },90000);
  it('waits for a Gmail Print PDF without sending again or creating evidence',()=>{
    const dir=mkdtempSync(path.join(tmpdir(),'outreachflow-waiting-pdf-'));
    try {
      const cli=path.join(process.cwd(),'node_modules','tsx','dist','cli.mjs');
      const worker=path.join(process.cwd(),'worker','index.ts');
      expect(spawnSync(process.execPath,[cli,worker,'--once'],{cwd:dir,encoding:'utf8'}).status).toBe(0);
      const db=new Database(path.join(dir,'data','outreachflow.db'));
      db.prepare("INSERT INTO users(id,email,name) VALUES('u','test@example.com','Test')").run();
      db.prepare("INSERT INTO batches(id,user_id,name,subject,body_html,body_text,state,mode) VALUES('b','u','Test batch','Subject','<p>Body</p>','Body','running','live')").run();
      db.prepare("INSERT INTO institutions(id,batch_id,name,social,email,approved,status,message_id) VALUES('i','b','Institution','@institution','test@example.com',1,'awaiting_gmail_pdf','already-sent')").run();
      const result=spawnSync(process.execPath,[cli,worker,'--once'],{cwd:dir,encoding:'utf8'});
      expect(result.status,result.stderr).toBe(0);
      const row=db.prepare("SELECT status,message_id,screenshot_path,drive_file_id,sheet_row FROM institutions WHERE id='i'").get() as {status:string;message_id:string;screenshot_path:string|null;drive_file_id:string|null;sheet_row:string|null};
      expect(row).toEqual({status:'awaiting_gmail_pdf',message_id:'already-sent',screenshot_path:null,drive_file_id:null,sheet_row:null});
      db.close();
    } finally {rmSync(dir,{recursive:true,force:true});}
  },90000);
});
