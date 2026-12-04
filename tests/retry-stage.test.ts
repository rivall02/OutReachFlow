import { describe, expect, it } from 'vitest';
import { retryStage } from '../lib/retry-stage';

describe('coba lagi dari checkpoint aman',()=>{
  it('mengantrekan ulang kegagalan sebelum request kirim dimulai',()=>{
    expect(retryStage({message_id:null,screenshot_path:null,drive_file_id:null})).toBe('queued');
  });
  it('tidak mengirim ulang pesan yang sudah memiliki Gmail message ID',()=>{
    expect(retryStage({message_id:'sent-id',screenshot_path:null,drive_file_id:null})).toBe('email_sent');
    expect(retryStage({message_id:'sent-id',screenshot_path:'evidence.png',drive_file_id:null})).toBe('evidence_captured');
    expect(retryStage({message_id:'sent-id',screenshot_path:'evidence.png',drive_file_id:'drive-id'})).toBe('evidence_uploaded');
  });
});
