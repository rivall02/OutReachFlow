import type { Institution } from './db';

export function retryStage(row:Pick<Institution,'message_id'|'screenshot_path'|'drive_file_id'>) {
  if(!row.message_id) return 'queued';
  if(!row.screenshot_path) return 'email_sent';
  if(!row.drive_file_id) return 'evidence_captured';
  return 'evidence_uploaded';
}
