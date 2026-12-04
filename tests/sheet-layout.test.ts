import { describe, expect, it } from 'vitest';
import { planSheetPlacement } from '../lib/sheet-layout';

describe('penempatan baris Google Sheets', () => {
  it('memulai di baris 6 meski baris 1 sampai 5 berisi header', () => {
    const rows = [['Judul'], ['Keterangan'], ['Tanggal'], ['Header A', 'Header B'], ['Nama instansi', 'Bukti']];
    expect(planSheetPlacement(rows, 6, 0, 1, 'Universitas A')).toEqual({ kind: 'new', rowNumber: 6, linkValue: '' });
  });

  it('mengabaikan nama di atas batas dan melanjutkan setelah data terakhir', () => {
    const rows = [['Universitas A'], [], [], [], [], ['Instansi B'], [], ['Instansi C']];
    expect(planSheetPlacement(rows, 6, 0, 1, 'Universitas A')).toEqual({ kind: 'new', rowNumber: 9, linkValue: '' });
  });

  it('memakai baris yang sudah memiliki nama tepat di bawah batas', () => {
    const rows = [[], [], [], [], [], ['Universitas A', 'https://drive.example/bukti']];
    expect(planSheetPlacement(rows, 6, 0, 1, 'universitas a')).toEqual({ kind: 'existing', rowNumber: 6, linkValue: 'https://drive.example/bukti' });
  });

  it('menghentikan pencocokan jika nama muncul dua kali dalam area data', () => {
    expect(() => planSheetPlacement([[], [], [], [], [], ['A'], ['A']], 6, 0, 1, 'A')).toThrow('Beberapa baris');
  });
});
