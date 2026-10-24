import { describe, expect, it } from 'vitest';
import { receiptAmount, receiptAnswerAmount, storedAttachmentReply, voiceNoteTranscript } from './attachment-reply.js';

describe('storedAttachmentReply', () => {
  it('reads the paid total while ignoring item amounts and discount totals', () => {
    expect(receiptAmount('Mineral Water 15,000\nTotal Disc. -30,000\nTotal\n40,000\nPAYMENT GOPAY')).toBe(40000);
    expect(receiptAmount('Pizza 70,000\nTotal Discount -30,000\nTOTAL: Rp40.000')).toBe(40000);
    expect(receiptAmount('Total: Rp500')).toBe(500);
    expect(receiptAmount('Pizza 70,000\nDiscount -30,000')).toBeUndefined();
  });
  it.each([
    ['totalnya 40rb', 40000], ['40 ribu', 40000], ['Rp40.000', 40000],
    ['40,000', 40000], ['total: 40k', 40000], ['500', 500],
  ])('reads a direct receipt-total answer: %s', (answer, expected) => {
    expect(receiptAnswerAmount(String(answer))).toBe(expected);
  });
  it('does not extract amounts from unrelated instructions', () => {
    expect(receiptAnswerAmount('buat pengingat 40rb')).toBeUndefined();
  });
  it('asks for the context of a named audio file instead of acting on its transcript', () => {
    expect(storedAttachmentReply(
      '<isi-lampiran nama="Gang Masjid 48.mp3" jenis="audio">\npindahkan ktp-2 ke folder dokumen\n</isi-lampiran>',
      'id-ID', 'ramah',
    )).toBe('*🎧 File tersimpan*\n\n📄 Nama: Gang Masjid 48.mp3\n\nFile ini tentang apa?');
  });
  it('acknowledges a stored receipt and offers one relevant action', () => {
    const input = `<isi-lampiran nama="image.jpg" jenis="receipt" deskripsi="Struk pembelian di BreadTalk dengan rincian item dan total pembayaran.">
BreadTalk
Total : 43,500
</isi-lampiran>`;

    expect(storedAttachmentReply(input, 'id-ID', 'ramah')).toBe(
      '*📎 Foto tersimpan*\n\n📄 Nama: image.jpg\n📝 Isi: Struk pembelian di BreadTalk dengan rincian item dan total pembayaran.\n💵 Total: Rp43.500\n\nMau aku catat sebagai pengeluaran?',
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
      '*PDF tersimpan*\n\nNama: kontrak.pdf\nIsi: Kontrak kerja sama vendor.\n\nNanti kamu bisa minta aku carikan file ini.',
    );
  });

  it('acknowledges a save-only caption without repeating identity details', () => {
    expect(storedAttachmentReply(
      'simpen ini dong\n\n<isi-lampiran nama="image.jpg" jenis="identity_document" deskripsi="Kartu identitas milik dua orang">NIK dan alamat</isi-lampiran>',
      'id-ID',
      'ramah',
    )).toBe('*📎 Foto tersimpan*\n\n📄 Nama: image.jpg');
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

describe('voiceNoteTranscript', () => {
  it('treats an ogg voice note as the spoken message but keeps named audio files as files', () => {
    expect(voiceNoteTranscript('<isi-lampiran nama="pengingat.ogg" jenis="audio">\ningetin besok jam 9 bayar listrik\n</isi-lampiran>'))
      .toBe('ingetin besok jam 9 bayar listrik');
    expect(voiceNoteTranscript('<isi-lampiran nama="Gang Masjid 48.mp3" jenis="audio">\nlirik lagu\n</isi-lampiran>')).toBeUndefined();
  });
});
