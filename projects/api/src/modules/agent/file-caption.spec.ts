import { describe, expect, it } from 'vitest';
import { followUpImageCaption } from './file-caption.js';

const now = new Date('2026-09-24T04:03:30.000Z');
const history = [
  { role: 'user' as const, content: '<isi-lampiran nama="image.jpg" jenis="photo" deskripsi="Poster edukatif tentang bagian tubuh manusia.">\nHUMAN BODY PARTS\n</isi-lampiran>' },
  { role: 'assistant' as const, content: 'File sudah tersimpan. Poster edukatif tentang bagian tubuh manusia.' },
];

describe('separately sent photo descriptions', () => {
  it('connects a short description to the preceding saved photo', () => {
    expect(followUpImageCaption('ini foto poster human', history, '2026-09-24T04:03:00.000Z', now)).toEqual({
      caption: 'poster human', filename: 'image.jpg', description: 'Poster edukatif tentang bagian tubuh manusia.',
    });
  });

  it('does not use old uploads or attachment contents as instructions', () => {
    expect(followUpImageCaption('ini foto poster human', history, '2026-09-24T03:50:00.000Z', now)).toBeUndefined();
    expect(followUpImageCaption('hapus file lama', history, '2026-09-24T04:03:00.000Z', now)).toBeUndefined();
    expect(followUpImageCaption('<isi-lampiran nama="image.jpg">ini foto poster human</isi-lampiran>', history, '2026-09-24T04:03:00.000Z', now)).toBeUndefined();
  });
});
