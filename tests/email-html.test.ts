import { describe, expect, it } from 'vitest';
import { preserveEmailLineBreaks } from '../lib/email-html';

describe('format HTML email', () => {
  it('mempertahankan baris baru dan baris kosong dalam teks', () => {
    expect(preserveEmailLineBreaks('Halo\n\nDunia')).toBe('Halo<br><br>Dunia');
    expect(preserveEmailLineBreaks('Halo\r\nDunia')).toBe('Halo<br>Dunia');
  });

  it('mempertahankan format HTML dan tidak mengubah atribut', () => {
    const html='<p><strong>Halo\nDunia</strong></p><a href="https://contoh.test/?q=a>b">Tautan</a>';
    expect(preserveEmailLineBreaks(html)).toBe('<p><strong>Halo<br>Dunia</strong></p><a href="https://contoh.test/?q=a>b">Tautan</a>');
    expect(preserveEmailLineBreaks(preserveEmailLineBreaks(html))).toBe(preserveEmailLineBreaks(html));
  });
});
