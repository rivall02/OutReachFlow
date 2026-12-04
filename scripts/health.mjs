import Database from 'better-sqlite3';
import path from 'node:path';

const mode=process.argv[2];
if(mode==='web') {
  const response=await fetch('http://127.0.0.1:3000/');
  if(!response.ok) process.exitCode=1;
} else if(mode==='worker') {
  const db=new Database(path.join(process.cwd(),'data','outreachflow.db'),{readonly:true,fileMustExist:true});
  try {
    const row=db.prepare("SELECT owner,heartbeat >= datetime('now','-15 seconds') AS recent FROM worker WHERE id=1").get();
    if(!row?.owner||!row.recent) process.exitCode=1;
  } finally {db.close();}
} else {
  process.exitCode=1;
}
