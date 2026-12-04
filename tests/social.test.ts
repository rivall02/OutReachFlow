import { describe, expect, it } from 'vitest';
import { importedSocial, socialProfileUrl } from '../lib/social';

describe('URL profil media sosial', () => {
  it('membuat URL Instagram dari username atau handle', () => {
    expect(socialProfileUrl('instagram', '@prooxocoris')).toBe('https://www.instagram.com/prooxocoris/');
    expect(socialProfileUrl('instagram', 'prooxocoris')).toBe('https://www.instagram.com/prooxocoris/');
  });

  it('membuat URL sesuai platform yang dipilih', () => {
    expect(socialProfileUrl('tiktok', '@contoh')).toBe('https://www.tiktok.com/@contoh/');
    expect(socialProfileUrl('linkedin', 'universitas-contoh')).toBe('https://www.linkedin.com/company/universitas-contoh/');
  });

  it('memerlukan platform untuk username impor dan menerima URL lengkap', () => {
    expect(importedSocial('@akun')).toEqual({ platform: '', account: '@akun' });
    expect(importedSocial('https://instagram.com/akun/')).toEqual({ platform: 'url', account: 'https://instagram.com/akun/' });
    expect(() => socialProfileUrl('', '@akun')).toThrow('Pilih platform');
    expect(socialProfileUrl('url', 'https://instagram.com/akun/')).toBe('https://instagram.com/akun/');
  });

  it('menolak URL dari platform lain dan username yang tidak valid', () => {
    expect(() => socialProfileUrl('instagram', 'https://evil.example/akun')).toThrow('URL harus berasal');
    expect(() => socialProfileUrl('instagram', 'akun lain')).toThrow('Username Instagram tidak valid');
  });
});
