import { describe, expect, it } from 'vitest';
import { requestedFileMove } from './file-move.js';

describe('file move requests', () => {
  it.each([
    ['pindahkan ktp-2 ke folder dokumen', { source: 'ktp-2', folder: 'dokumen' }],
    ['pindah file KTP saya ke folder Arsip dong', { source: 'KTP', folder: 'Arsip' }],
    ['move report.pdf to folder Documents', { source: 'report.pdf', folder: 'Documents' }],
  ])('extracts the file and destination from %s', (text, expected) => {
    expect(requestedFileMove(text)).toEqual(expected);
  });

  it('does not mistake a rename for a move', () => {
    expect(requestedFileMove('ubah file ktp jadi ktp-2')).toBeUndefined();
  });
});
