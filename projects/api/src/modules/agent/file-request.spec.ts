import { describe, expect, it } from 'vitest';
import { matchesRequestedFile, requestedFileName } from './file-request.js';

describe('named file requests', () => {
  it.each([
    ['kirimin fileTESTFILE dong', 'TESTFILE'],
    ['kirimin file TESTFILE dong', 'TESTFILE'],
    ['tolong kirim dokumen Kontrak.pdf', 'Kontrak.pdf'],
    ['cari foto Liburan 2026 ya', 'Liburan 2026'],
    ['minta ktp saya dong', 'ktp'],
    ['kirimin paspor gue ya', 'paspor'],
    ['minta invoice.pdf dong', 'invoice.pdf'],
    ['kirimin semua file KTP saya dong', 'KTP'],
  ])('extracts a file name from %s', (text, name) => {
    expect(requestedFileName(text)).toBe(name);
  });

  it('leaves vague references to conversation handling', () => {
    expect(requestedFileName('kirimin file itu dong')).toBeUndefined();
    expect(requestedFileName('minta jadwal saya dong')).toBeUndefined();
  });

  it('matches a saved filename when the extension was omitted', () => {
    expect(matchesRequestedFile('TESTFILE.pdf', 'TESTFILE')).toBe(true);
    expect(matchesRequestedFile('TESTFILE-backup.pdf', 'TESTFILE')).toBe(false);
  });
});
