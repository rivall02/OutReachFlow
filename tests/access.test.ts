import { describe,expect,it } from 'vitest';
import { googleAccountAllowed } from '../lib/access';

describe('akses akun Google pada server produksi',()=>{
  it('hanya mengizinkan email dalam daftar produksi',()=>{
    expect(googleAccountAllowed('12410056@student.unklab.ac.id','production','12410056@student.unklab.ac.id')).toBe(true);
    expect(googleAccountAllowed('USER@example.com','production','other@example.com, user@example.com')).toBe(true);
    expect(googleAccountAllowed('stranger@example.com','production','user@example.com')).toBe(false);
    expect(googleAccountAllowed('stranger@example.com','production','')).toBe(false);
  });
  it('tidak mengubah login lokal saat pengembangan',()=>{
    expect(googleAccountAllowed('developer@example.com','development',undefined)).toBe(true);
  });
});
