import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';

const root = path.join(process.cwd(), 'data');
fs.mkdirSync(root, { recursive: true });
export const db = new Database(path.join(root, 'outreachflow.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');
db.exec(`
CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, name TEXT NOT NULL, token_cipher TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS sessions (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS oauth_states (state TEXT PRIMARY KEY, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS settings (user_id TEXT PRIMARY KEY REFERENCES users(id), folder_id TEXT, sheet_id TEXT, sheet_tab TEXT, name_column TEXT NOT NULL DEFAULT 'A', link_column TEXT NOT NULL DEFAULT 'B', start_row INTEGER NOT NULL DEFAULT 1, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS batches (id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), name TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', subject TEXT NOT NULL, body_html TEXT NOT NULL, body_text TEXT NOT NULL, state TEXT NOT NULL DEFAULT 'draft', mode TEXT NOT NULL DEFAULT 'live', folder_id TEXT, sheet_id TEXT, sheet_tab TEXT, name_column TEXT, link_column TEXT, start_row INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS attachments (id TEXT PRIMARY KEY, batch_id TEXT NOT NULL REFERENCES batches(id), original_name TEXT NOT NULL, storage_path TEXT NOT NULL, mime TEXT NOT NULL, size INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS institutions (id TEXT PRIMARY KEY, batch_id TEXT NOT NULL REFERENCES batches(id), name TEXT NOT NULL, social TEXT NOT NULL, website TEXT, email TEXT, source_url TEXT, confidence TEXT, verified TEXT, approved INTEGER NOT NULL DEFAULT 0, status TEXT NOT NULL DEFAULT 'draft', message_id TEXT, thread_id TEXT, sent_at TEXT, source_pdf_path TEXT, screenshot_path TEXT, drive_file_id TEXT, drive_url TEXT, sheet_row TEXT, error TEXT, checked_sources TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(batch_id, name));
CREATE TABLE IF NOT EXISTS candidates (id TEXT PRIMARY KEY, institution_id TEXT NOT NULL REFERENCES institutions(id), email TEXT NOT NULL, source_url TEXT NOT NULL, source_type TEXT NOT NULL, confidence TEXT NOT NULL, verified TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(institution_id,email,source_url));
CREATE TABLE IF NOT EXISTS activity (id TEXT PRIMARY KEY, batch_id TEXT, institution_id TEXT, stage TEXT NOT NULL, detail TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS worker (id INTEGER PRIMARY KEY CHECK(id=1), heartbeat TEXT, browser_email TEXT);
INSERT OR IGNORE INTO worker(id) VALUES (1);
`);
try {db.exec('ALTER TABLE worker ADD COLUMN owner TEXT');} catch {/* Existing database already has the lease column. */}
try {db.exec('ALTER TABLE institutions ADD COLUMN drive_pending_id TEXT');} catch {/* Existing database already has the upload ID column. */}
if (!(db.pragma('table_info(institutions)') as {name:string}[]).some(column=>column.name==='source_pdf_path')) db.exec('ALTER TABLE institutions ADD COLUMN source_pdf_path TEXT');
if (!(db.pragma('table_info(institutions)') as {name:string}[]).some(column=>column.name==='source_eml_path')) db.exec('ALTER TABLE institutions ADD COLUMN source_eml_path TEXT');
if (!(db.pragma('table_info(settings)') as {name:string}[]).some(column=>column.name==='start_row')) db.exec('ALTER TABLE settings ADD COLUMN start_row INTEGER NOT NULL DEFAULT 1');
if (!(db.pragma('table_info(batches)') as {name:string}[]).some(column=>column.name==='start_row')) db.exec('ALTER TABLE batches ADD COLUMN start_row INTEGER NOT NULL DEFAULT 1');

export const id = () => crypto.randomUUID();
export function log(batchId: string | null, institutionId: string | null, stage: string, detail: string) {
  db.prepare('INSERT INTO activity(id,batch_id,institution_id,stage,detail) VALUES(?,?,?,?,?)').run(id(),batchId,institutionId,stage,detail);
}
export type Institution = { id:string; batch_id:string; name:string; social:string; website:string|null; email:string|null; source_url:string|null; confidence:string|null; verified:string|null; approved:number; status:string; message_id:string|null; thread_id:string|null; sent_at:string|null; source_pdf_path:string|null; source_eml_path:string|null; screenshot_path:string|null; drive_pending_id:string|null; drive_file_id:string|null; drive_url:string|null; sheet_row:string|null; error:string|null; checked_sources:string|null };
export type Batch = { id:string; user_id:string; name:string; notes:string; subject:string; body_html:string; body_text:string; state:string; mode:string; folder_id:string|null; sheet_id:string|null; sheet_tab:string|null; name_column:string|null; link_column:string|null; start_row:number };
