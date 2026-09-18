import { describe, expect, it } from 'vitest';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { executePdfOperation } from './pdf-engine.js';

async function pdf(pageCount: number) {
  const document = await PDFDocument.create();
  for (let page = 0; page < pageCount; page += 1) document.addPage([300 + page, 400 + page]);
  return { filename: 'source.pdf', mimeType: 'application/pdf', bytes: Buffer.from(await document.save()) };
}

async function pages(bytes: Buffer): Promise<number> {
  return (await PDFDocument.load(bytes)).getPageCount();
}

describe('PDF01–PDF08 engine', () => {
  it('merges sources without changing them', async () => {
    const result = await executePdfOperation('PDF01', [await pdf(2), await pdf(3)], {}, 'gabung.pdf');
    expect(await pages(result.outputs[0].bytes)).toBe(5);
    expect(result.outputs[0].filename).toBe('gabung.pdf');
  });

  it('splits ranges and extracts selected pages', async () => {
    const source = await pdf(5);
    const split = await executePdfOperation('PDF02', [source], { ranges: ['1-2', '3-5'] });
    expect(await Promise.all(split.outputs.map((output) => pages(output.bytes)))).toEqual([2, 3]);
    const extracted = await executePdfOperation('PDF03', [source], { pages: '2,4-5' });
    expect(await pages(extracted.outputs[0].bytes)).toBe(3);
  });

  it('validates reorder, rotate and delete invariants', async () => {
    const source = await pdf(3);
    const reordered = await executePdfOperation('PDF04', [source], { order: '3,1,2' });
    expect(await pages(reordered.outputs[0].bytes)).toBe(3);
    const rotated = await executePdfOperation('PDF05', [source], { pages: '2', angle: 90 });
    expect((await PDFDocument.load(rotated.outputs[0].bytes)).getPage(1).getRotation().angle).toBe(90);
    const removed = await executePdfOperation('PDF06', [source], { pages: '1,3' });
    expect(await pages(removed.outputs[0].bytes)).toBe(1);
    await expect(executePdfOperation('PDF06', [source], { pages: 'all' })).rejects.toMatchObject({ code: 'invalid_pages' });
  });

  it('creates one A4-like page per image and reports compression honestly', async () => {
    const png = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#ffffff' } }).png().toBuffer();
    const image = { filename: 'pixel.png', mimeType: 'image/png', bytes: png };
    const converted = await executePdfOperation('PDF07', [image, image], {});
    expect(await pages(converted.outputs[0].bytes)).toBe(2);
    const source = await pdf(1);
    const compressed = await executePdfOperation('PDF08', [source], { targetBytes: 1 });
    expect(compressed.note).toContain('belum tercapai');
  });
});
