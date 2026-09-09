import { formatWhatsAppText } from './whatsapp-format.js';

describe('WhatsApp formatting', () => {
  it('converts bold, headings and links', () => {
    expect(formatWhatsAppText('## Catatan\n**Sudah disimpan**\n[Buka](https://example.com/a?x=1&y=2)'))
      .toBe('*Catatan*\n*Sudah disimpan*\nBuka: https://example.com/a?x=1&y=2');
  });
  it('preserves code, native bold and URL bytes', () => {
    const text = '*Catatan* `**literal**` ```[code](https://example.com)``` https://example.com/a__b?x=**value**&y=%2F';
    expect(formatWhatsAppText(text)).toBe(text);
  });
});
