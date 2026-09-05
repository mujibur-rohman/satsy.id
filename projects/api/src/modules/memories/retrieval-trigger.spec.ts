import { shouldRetrieveMemory } from './retrieval-trigger.js';

describe('when memory is worth retrieving', () => {
  it('skips a plain capture', () => {
    for (const text of [
      'ingetin besok jam 9 meeting',
      'harus revisi proposal klien A',
      'beli kopi',
      'password wifi kantor: rahasia123',
    ]) {
      expect(shouldRetrieveMemory(text)).toBe(false);
    }
  });

  it('retrieves for a question', () => {
    for (const text of [
      'nomor invoice klien B berapa',
      'kapan kontrak vendor catering habis',
      'siapa yang pegang akun itu',
      'password wifi kantor apa ya?',
    ]) {
      expect(shouldRetrieveMemory(text)).toBe(true);
    }
  });

  it('retrieves when the message points at something earlier', () => {
    for (const text of [
      'yang kemarin aku simpen mana',
      'file itu masih ada nggak',
      'tadi aku bilang apa',
    ]) {
      expect(shouldRetrieveMemory(text)).toBe(true);
    }
  });

  /** "apa" inside "siapkan" must not count — that is a capture, not a question. */
  it('does not fire on a word that merely contains a question word', () => {
    expect(shouldRetrieveMemory('siapkan bahan presentasi')).toBe(false);
    expect(shouldRetrieveMemory('kapanpun boleh')).toBe(false);
  });
});
