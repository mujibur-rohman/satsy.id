import { CHUNK_CHARACTERS, MAX_CHUNKS, chunk } from './chunks.js';

const sentence = (index: number) =>
  `Ini kalimat nomor ${index} yang panjangnya cukup untuk mengisi sebuah potongan dokumen. `;

describe('Document chunking', () => {
  it('leaves a short document in one piece', () => {
    expect(chunk('Nomor invoice INV-2026-0871.')).toEqual([
      'Nomor invoice INV-2026-0871.',
    ]);
  });

  it('has nothing to say about nothing', () => {
    expect(chunk('   ')).toEqual([]);
  });

  it('breaks where the writing breaks, not mid-sentence', () => {
    const text = Array.from({ length: 60 }, (_, index) => sentence(index)).join(
      '',
    );
    const pieces = chunk(text);

    expect(pieces.length).toBeGreaterThan(1);
    for (const piece of pieces) {
      expect(piece.length).toBeLessThanOrEqual(CHUNK_CHARACTERS);
      expect(piece).toMatch(/\.$/u);
    }
  });

  it('overlaps, so a sentence on the seam is findable from either side', () => {
    const text = Array.from({ length: 40 }, (_, index) => sentence(index)).join(
      '',
    );
    const [first, second] = chunk(text);

    // The second piece starts before the first one ended.
    expect(first).toContain(second.slice(0, 60));
  });

  it('refuses to harvest a book', () => {
    const text = 'kata '.repeat(200_000);

    expect(chunk(text)).toHaveLength(MAX_CHUNKS);
  });

  it('cuts a wall of text with no punctuation rather than looping', () => {
    const pieces = chunk('x'.repeat(5000));

    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.every((piece) => piece.length <= CHUNK_CHARACTERS)).toBe(
      true,
    );
  });
});
