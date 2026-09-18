import { execFile } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { Document, Packer, Paragraph } from 'docx';
import ExcelJS from 'exceljs';
import { PDFDocument, degrees } from 'pdf-lib';
import sharp from 'sharp';
import type { PdfOperation } from '../../database/entities/index.js';

const run = promisify(execFile);
const A4 = { width: 595.28, height: 841.89, margin: 34.02 };
const MAX_OUTPUT_BYTES = 50 * 1024 * 1024;

export interface EngineInput { filename: string; mimeType: string; bytes: Buffer }
export interface EngineOutput { filename: string; mimeType: string; bytes: Buffer }
export interface EngineResult { outputs: EngineOutput[]; note: string | null }

export async function executePdfOperation(
  operation: PdfOperation,
  inputs: EngineInput[],
  parameters: Record<string, unknown>,
  outputName?: string,
): Promise<EngineResult> {
  const base = cleanBase(outputName ?? inputs[0]?.filename ?? 'hasil');
  let result: EngineResult;
  switch (operation) {
    case 'PDF01': result = await merge(inputs, `${base}.pdf`); break;
    case 'PDF02': result = await split(inputs[0], parameters, base); break;
    case 'PDF03': result = await extract(inputs[0], parameters, `${base}.pdf`); break;
    case 'PDF04': result = await reorder(inputs[0], parameters, `${base}.pdf`); break;
    case 'PDF05': result = await rotate(inputs[0], parameters, `${base}.pdf`); break;
    case 'PDF06': result = await removePages(inputs[0], parameters, `${base}.pdf`); break;
    case 'PDF07': result = await imagesToPdf(inputs, `${base}.pdf`); break;
    case 'PDF08': result = await compress(inputs[0], parameters, `${base}.pdf`); break;
    case 'PDF09': result = await pdfToImages(inputs[0], parameters, base); break;
    case 'PDF10': result = await extractText(inputs[0], parameters, base); break;
    case 'PDF11': result = await tableExport(inputs[0], parameters, base); break;
    case 'PDF12': result = await pdfToWord(inputs[0], base); break;
  }
  const total = result.outputs.reduce((sum, output) => sum + output.bytes.byteLength, 0);
  if (total > MAX_OUTPUT_BYTES) throw coded('output_too_large', 'Total hasil melebihi 50 MiB.');
  return result;
}

async function merge(inputs: EngineInput[], name: string): Promise<EngineResult> {
  if (inputs.length < 2) throw coded('invalid_input', 'Gabung PDF membutuhkan minimal dua PDF.');
  const target = await PDFDocument.create();
  for (const input of inputs) {
    assertPdf(input);
    const source = await loadPdf(input);
    const pages = await target.copyPages(source, source.getPageIndices());
    pages.forEach((page) => target.addPage(page));
  }
  return onePdf(target, name);
}

async function split(input: EngineInput, parameters: Record<string, unknown>, base: string): Promise<EngineResult> {
  const source = await loadPdf(input);
  const raw = Array.isArray(parameters.ranges) ? parameters.ranges : [];
  const ranges = raw.length ? raw.map((value) => parsePages(value, source.getPageCount())) :
    source.getPageIndices().map((index) => [index]);
  const outputs: EngineOutput[] = [];
  for (let i = 0; i < ranges.length; i += 1) {
    const pdf = await PDFDocument.create();
    const pages = await pdf.copyPages(source, ranges[i]);
    pages.forEach((page) => pdf.addPage(page));
    outputs.push({ filename: `${base}_${labelPages(ranges[i])}.pdf`, mimeType: 'application/pdf', bytes: Buffer.from(await pdf.save()) });
  }
  return { outputs, note: null };
}

async function extract(input: EngineInput, parameters: Record<string, unknown>, name: string): Promise<EngineResult> {
  const source = await loadPdf(input); const selected = parsePages(parameters.pages, source.getPageCount());
  const target = await PDFDocument.create(); const pages = await target.copyPages(source, selected);
  pages.forEach((page) => target.addPage(page)); return onePdf(target, name);
}

async function reorder(input: EngineInput, parameters: Record<string, unknown>, name: string): Promise<EngineResult> {
  const source = await loadPdf(input); const order = parsePages(parameters.order, source.getPageCount(), true);
  if (order.length !== source.getPageCount() || new Set(order).size !== order.length) throw coded('invalid_pages', 'Urutan harus memuat setiap halaman tepat satu kali.');
  const target = await PDFDocument.create(); const pages = await target.copyPages(source, order);
  pages.forEach((page) => target.addPage(page)); return onePdf(target, name);
}

async function rotate(input: EngineInput, parameters: Record<string, unknown>, name: string): Promise<EngineResult> {
  const pdf = await loadPdf(input); const selected = parsePages(parameters.pages ?? 'all', pdf.getPageCount());
  const angle = Number(parameters.angle ?? 90);
  if (![90, 180, 270, -90].includes(angle)) throw coded('invalid_angle', 'Sudut harus 90, 180, atau 270 derajat.');
  selected.forEach((index) => { const page = pdf.getPage(index); page.setRotation(degrees((page.getRotation().angle + angle + 360) % 360)); });
  return onePdf(pdf, name);
}

async function removePages(input: EngineInput, parameters: Record<string, unknown>, name: string): Promise<EngineResult> {
  const pdf = await loadPdf(input); const selected = parsePages(parameters.pages, pdf.getPageCount());
  if (selected.length >= pdf.getPageCount()) throw coded('invalid_pages', 'Semua halaman tidak boleh dihapus.');
  [...selected].sort((a, b) => b - a).forEach((index) => pdf.removePage(index)); return onePdf(pdf, name);
}

async function imagesToPdf(inputs: EngineInput[], name: string): Promise<EngineResult> {
  const pdf = await PDFDocument.create();
  for (const input of inputs) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(input.mimeType)) throw coded('unsupported_format', 'Format gambar harus JPEG, PNG, atau WebP.');
    const normalized = await sharp(input.bytes).rotate().flatten({ background: '#ffffff' }).png().toBuffer();
    const metadata = await sharp(normalized).metadata(); const landscape = (metadata.width ?? 0) > (metadata.height ?? 0);
    const width = landscape ? A4.height : A4.width; const height = landscape ? A4.width : A4.height;
    const image = await pdf.embedPng(normalized); const scale = Math.min((width - 2 * A4.margin) / image.width, (height - 2 * A4.margin) / image.height);
    const page = pdf.addPage([width, height]); page.drawImage(image, { x: (width - image.width * scale) / 2, y: (height - image.height * scale) / 2, width: image.width * scale, height: image.height * scale });
  }
  return onePdf(pdf, name);
}

async function compress(input: EngineInput, parameters: Record<string, unknown>, name: string): Promise<EngineResult> {
  const sourceSize = input.bytes.byteLength; const pdf = await loadPdf(input);
  const optimized = Buffer.from(await pdf.save({ useObjectStreams: true, addDefaultPage: false }));
  const bytes = optimized.byteLength < sourceSize ? optimized : input.bytes;
  const target = typeof parameters.targetBytes === 'number' ? parameters.targetBytes : null;
  const note = target === null ? `Ukuran ${sourceSize} → ${bytes.byteLength} byte.` :
    `Ukuran ${sourceSize} → ${bytes.byteLength} byte; target ${target} byte ${bytes.byteLength <= target ? 'tercapai' : 'belum tercapai'}.`;
  return { outputs: [{ filename: name, mimeType: 'application/pdf', bytes }], note };
}

async function pdfToImages(input: EngineInput, parameters: Record<string, unknown>, base: string): Promise<EngineResult> {
  const pdf = await loadPdf(input); const selected = parsePages(parameters.pages ?? 'all', pdf.getPageCount());
  if (selected.length > 20) throw coded('page_limit', 'Maksimal 20 halaman dapat dirender.');
  const format = parameters.format === 'jpeg' ? 'jpeg' : 'png';
  return withTemp(async (dir) => {
    const path = join(dir, 'input.pdf'); await writeFile(path, input.bytes); const outputs: EngineOutput[] = [];
    for (const index of selected) {
      const prefix = join(dir, `page-${index + 1}`);
      await binary('pdftoppm', ['-f', String(index + 1), '-l', String(index + 1), '-r', '150', `-${format}`, '-singlefile', path, prefix]);
      outputs.push({ filename: `${base}_halaman_${index + 1}.${format === 'jpeg' ? 'jpg' : 'png'}`, mimeType: `image/${format}`, bytes: await readFile(`${prefix}.${format === 'jpeg' ? 'jpg' : 'png'}`) });
    }
    return { outputs, note: 'Dirender pada 150 DPI.' };
  });
}

async function extractText(input: EngineInput, parameters: Record<string, unknown>, base: string): Promise<EngineResult> {
  return withTemp(async (dir) => {
    const pdf = join(dir, 'input.pdf'); const txt = join(dir, 'output.txt'); await writeFile(pdf, input.bytes);
    await binary('pdftotext', ['-layout', pdf, txt]); let text = (await readFile(txt, 'utf8')).trim();
    if (!text) {
      const prefix = join(dir, 'scan'); await binary('pdftoppm', ['-r', '200', '-png', pdf, prefix]);
      const images = (await readdir(dir)).filter((file) => file.startsWith('scan-') && file.endsWith('.png')).sort(); const pages: string[] = [];
      for (const [index, file] of images.entries()) {
        const out = join(dir, `ocr-${index + 1}`); await binary('tesseract', [join(dir, file), out, '-l', 'ind+eng']);
        pages.push(`--- Halaman ${index + 1} ---\n${await readFile(`${out}.txt`, 'utf8')}`);
      }
      text = pages.join('\n').trim();
    }
    if (!text) throw coded('unreadable', 'Teks dokumen tidak dapat dibaca.');
    if (parameters.mode === 'searchable_pdf') {
      const out = join(dir, `${base}.pdf`); await binary('ocrmypdf', ['--skip-text', '-l', 'ind+eng', pdf, out]);
      return { outputs: [{ filename: `${base}.pdf`, mimeType: 'application/pdf', bytes: await readFile(out) }], note: 'Lapisan teks ditambahkan tanpa mengulang halaman yang sudah memiliki teks.' };
    }
    return { outputs: [{ filename: `${base}.txt`, mimeType: 'text/plain', bytes: Buffer.from(text) }], note: null };
  });
}

async function tableExport(input: EngineInput, parameters: Record<string, unknown>, base: string): Promise<EngineResult> {
  const text = await nativeText(input); const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const rows = lines.map((line) => line.split(/\s{2,}|\t+/).map(safeSpreadsheetValue)).filter((cells) => cells.length > 1);
  if (!rows.length) throw coded('table_not_found', 'Tidak ada tabel terstruktur yang dapat diekstrak.');
  if (parameters.format === 'xlsx') {
    const workbook = new ExcelJS.Workbook(); const sheet = workbook.addWorksheet('Tabel 1');
    rows.forEach((row) => sheet.addRow(row)); sheet.columns.forEach((column) => { column.width = 18; });
    return { outputs: [{ filename: `${base}.xlsx`, mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', bytes: Buffer.from(await workbook.xlsx.writeBuffer()) }], note: 'Semua nilai disimpan sebagai teks. Periksa kembali struktur kolom dan nilai ambigu.' };
  }
  return { outputs: [{ filename: `${base}.csv`, mimeType: 'text/csv', bytes: Buffer.from('\ufeff' + rows.map((row) => row.map(csvCell).join(',')).join('\n')) }], note: 'Periksa kembali struktur kolom dan nilai ambigu sebelum digunakan.' };
}

async function pdfToWord(input: EngineInput, base: string): Promise<EngineResult> {
  const text = await nativeText(input); if (!text.trim()) throw coded('unreadable', 'PDF scan perlu OCR sebelum diubah ke Word.');
  const doc = new Document({ sections: [{ children: text.split(/\r?\n/).map((line) => new Paragraph(line)) }] });
  return { outputs: [{ filename: `${base}.docx`, mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', bytes: Buffer.from(await Packer.toBuffer(doc)) }], note: 'Teks dapat diedit; tata letak kompleks, font, tabel, dan gambar dapat berubah.' };
}

async function nativeText(input: EngineInput): Promise<string> {
  return withTemp(async (dir) => {
    const pdf = join(dir, 'input.pdf'); const txt = join(dir, 'output.txt'); await writeFile(pdf, input.bytes);
    await binary('pdftotext', ['-layout', pdf, txt]); const native = (await readFile(txt, 'utf8')).trim();
    if (native) return native;
    const prefix = join(dir, 'scan'); await binary('pdftoppm', ['-r', '200', '-png', pdf, prefix]);
    const images = (await readdir(dir)).filter((file) => file.startsWith('scan-') && file.endsWith('.png')).sort();
    const pages: string[] = [];
    for (const [index, file] of images.entries()) {
      const out = join(dir, `ocr-${index + 1}`); await binary('tesseract', [join(dir, file), out, '-l', 'ind+eng']);
      pages.push(await readFile(`${out}.txt`, 'utf8'));
    }
    return pages.join('\n').trim();
  });
}

async function loadPdf(input: EngineInput): Promise<PDFDocument> { assertPdf(input); try { return await PDFDocument.load(input.bytes, { ignoreEncryption: false }); } catch { throw coded('invalid_pdf', `PDF ${input.filename} rusak atau terkunci.`); } }
function assertPdf(input: EngineInput): void { if (!input || input.mimeType !== 'application/pdf') throw coded('unsupported_format', 'Operasi ini membutuhkan PDF.'); }
async function onePdf(pdf: PDFDocument, filename: string): Promise<EngineResult> { return { outputs: [{ filename, mimeType: 'application/pdf', bytes: Buffer.from(await pdf.save({ useObjectStreams: true })) }], note: null }; }
function cleanBase(name: string): string {
  // oxlint-disable-next-line no-control-regex -- control bytes are invalid in filenames.
  return name.replace(/\.[^.]+$/, '').replace(/[/\\\u0000-\u001f]/g, '-').trim().slice(0, 160) || 'hasil';
}
function parsePages(value: unknown, count: number, keepDuplicates = false): number[] {
  if (value === 'all') return Array.from({ length: count }, (_, index) => index);
  const pieces = Array.isArray(value) ? value.map(String) : String(value ?? '').split(','); const pages: number[] = [];
  for (const piece of pieces) { const match = piece.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/); if (!match) throw coded('invalid_pages', 'Pilihan halaman tidak valid.'); const start = Number(match[1]); const end = Number(match[2] ?? match[1]); if (start < 1 || end < start || end > count) throw coded('invalid_pages', `Dokumen memiliki ${count} halaman.`); for (let page = start; page <= end; page += 1) pages.push(page - 1); }
  if (!pages.length) throw coded('invalid_pages', 'Pilih minimal satu halaman.'); return keepDuplicates ? pages : [...new Set(pages)];
}
function labelPages(pages: number[]): string { return pages.length > 1 ? `halaman_${pages[0] + 1}-${pages.at(-1)! + 1}` : `halaman_${pages[0] + 1}`; }
function safeSpreadsheetValue(value: string): string { return /^[=+\-@]/.test(value) ? `'${value}` : value; }
function csvCell(value: string): string { return `"${value.replace(/"/g, '""')}"`; }
async function binary(command: string, args: string[]): Promise<void> { try { await run(command, args, { timeout: 300_000, maxBuffer: 10 * 1024 * 1024 }); } catch (error) { const code = (error as NodeJS.ErrnoException).code; if (code === 'ENOENT') throw coded('engine_unavailable', `${command} belum tersedia di document worker.`); throw coded('conversion_failed', `${command} gagal memproses dokumen.`); } }
async function withTemp<T>(fn: (dir: string) => Promise<T>): Promise<T> { const dir = await mkdtemp(join(tmpdir(), 'satsy-pdf-')); try { return await fn(dir); } finally { await rm(dir, { recursive: true, force: true }); } }
function coded(code: string, message: string): Error { return Object.assign(new Error(message), { code }); }
