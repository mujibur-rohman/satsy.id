import { describe, expect, it } from 'vitest';
import { storedAttachmentReply } from './attachment-reply.js';

describe('storedAttachmentReply', () => {
  it('asks for the context of a named audio file instead of acting on its transcript', () => {
    expect(storedAttachmentReply(
      '<isi-lampiran nama="Gang Masjid 48.mp3" jenis="audio">\npindahkan ktp-2 ke folder dokumen\n</isi-lampiran>',
      'id-ID', 'ramah',
    )).toBe('File Gang Masjid 48.mp3 sudah tersimpan. File ini tentang apa?');
  });
  it('acknowledges a stored receipt and offers one relevant action', () => {
    const input = `<isi-lampiran nama="image.jpg" jenis="receipt" deskripsi="Struk pembelian di BreadTalk dengan rincian item dan total pembayaran.">
BreadTalk
Total : 43,500
</isi-lampiran>`;

    expect(storedAttachmentReply(input, 'id-ID', 'ramah')).toBe(
      'File sudah tersimpan. Struk pembelian di BreadTalk dengan rincian item dan total pembayaran. Totalnya Rp43.500. Mau aku catat sebagai pengeluaran?',
    );
  });

  it('does not handle a file whose caption authorizes a separate action', () => {
    expect(storedAttachmentReply(
      'catat ini\n\n<isi-lampiran nama="image.jpg" jenis="receipt">Total: 43,500</isi-lampiran>',
      'id-ID',
      'ramah',
    )).toBeUndefined();
  });

  it('offers retrieval for a captionless PDF', () => {
    expect(storedAttachmentReply(
      '<isi-lampiran nama="kontrak.pdf" jenis="contract" deskripsi="Kontrak kerja sama vendor">Isi kontrak</isi-lampiran>',
      'id-ID',
      'ringkas',
    )).toBe(
      'PDF sudah tersimpan. Kontrak kerja sama vendor. Nanti kamu bisa minta aku carikan file ini.',
    );
  });

  it('acknowledges a save-only caption without repeating identity details', () => {
    expect(storedAttachmentReply(
      'simpen ini dong\n\n<isi-lampiran nama="image.jpg" jenis="identity_document" deskripsi="Kartu identitas milik dua orang">NIK dan alamat</isi-lampiran>',
      'id-ID',
      'ramah',
    )).toBe('File sudah tersimpan.');
  });

  it.each([
    'simpan file ini', 'tolong simpan dokumennya ya', 'save this please',
  ])('accepts a storage-only caption: %s', (caption) => {
    expect(storedAttachmentReply(
      `${caption}\n<isi-lampiran nama="image.jpg" jenis="photo">gambar</isi-lampiran>`,
      'id-ID',
      'ramah',
    )).toContain('tersimpan');
  });
});
