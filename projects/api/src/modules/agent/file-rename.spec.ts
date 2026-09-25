import { describe, expect, it } from 'vitest';
import { requestedFileRename } from './file-rename.js';

describe('file rename requests', () => {
  it.each([
    ['ubah file ktp jadi ktp-2 dong', { source: 'ktp', filename: 'ktp-2' }],
    ['ganti nama file KTP saya menjadi KTP-baru.pdf', { source: 'KTP', filename: 'KTP-baru.pdf' }],
    ['rename file laporan.pdf to laporan-final', { source: 'laporan.pdf', filename: 'laporan-final' }],
  ])('extracts the source and new filename from %s', (text, expected) => {
    expect(requestedFileRename(text)).toEqual(expected);
  });

  it('does not mistake a file content change for a rename', () => {
    expect(requestedFileRename('ubah isi file ktp jadi baru')).toBeUndefined();
  });
});
