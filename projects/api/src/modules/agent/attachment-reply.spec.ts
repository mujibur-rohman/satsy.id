import { describe, expect, it } from 'vitest';
import { captionlessAttachmentReply } from './attachment-reply.js';

describe('captionlessAttachmentReply', () => {
  it('acknowledges a stored receipt and offers one relevant action', () => {
    const input = `<isi-lampiran nama="image.jpg" jenis="receipt" deskripsi="Struk pembelian di BreadTalk dengan rincian item dan total pembayaran.">
BreadTalk
Total : 43,500
</isi-lampiran>`;

    expect(captionlessAttachmentReply(input, 'id-ID', 'ramah')).toBe(
      'File sudah tersimpan. Struk pembelian di BreadTalk dengan rincian item dan total pembayaran. Totalnya Rp43.500. Mau aku catat sebagai pengeluaran?',
    );
  });

  it('does not handle a file whose caption authorizes a separate action', () => {
    expect(captionlessAttachmentReply(
      'catat ini\n\n<isi-lampiran nama="image.jpg" jenis="receipt">Total: 43,500</isi-lampiran>',
      'id-ID',
      'ramah',
    )).toBeUndefined();
  });

  it('offers summarization for a captionless PDF', () => {
    expect(captionlessAttachmentReply(
      '<isi-lampiran nama="kontrak.pdf" jenis="contract" deskripsi="Kontrak kerja sama vendor">Isi kontrak</isi-lampiran>',
      'id-ID',
      'ringkas',
    )).toBe(
      'PDF sudah tersimpan. Kontrak kerja sama vendor. Mau aku ringkas isinya?',
    );
  });
});
