export type SheetPlacement = { kind: 'existing' | 'new'; rowNumber: number; linkValue: string };

export function planSheetPlacement(rows: unknown[][], startRow: number, nameIndex: number, linkIndex: number, institutionName: string): SheetPlacement {
  if (!Number.isSafeInteger(startRow) || startRow < 1) throw new Error('Baris awal spreadsheet tidak valid.');
  const name = institutionName.trim().toLowerCase();
  const matches: SheetPlacement[] = [];
  let lastOccupied = startRow - 1;

  for (let index = startRow - 1; index < rows.length; index++) {
    const values = rows[index] || [];
    if (values.some(value => String(value ?? '').trim() !== '')) lastOccupied = index + 1;
    if (String(values[nameIndex] ?? '').trim().toLowerCase() === name) {
      matches.push({ kind: 'existing', rowNumber: index + 1, linkValue: String(values[linkIndex] ?? '') });
    }
  }
  if (matches.length > 1) throw new Error('Beberapa baris spreadsheet cocok; perlu pemeriksaan manual.');
  return matches[0] || { kind: 'new', rowNumber: Math.max(startRow, lastOccupied + 1), linkValue: '' };
}
