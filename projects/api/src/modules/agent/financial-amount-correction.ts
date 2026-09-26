import { withoutIngestedBlocks } from '../ingest/media.js';

const amountToken = /(?:\brp\s*\d[\d.]*\b|\b\d[\d.]*\s*(?:rb|ribu|k|jt|juta|rupiah)\b|\b\d{4,}\b)/giu;
const correction = /^(?:eh|maksudnya|maksudku|ralat|koreksi|maaf|sorry|actually|i meant)\s+(?:(?:jadi|yang benar|yg bener)\s+)?((?:rp\s*)?\d[\d.]*(?:\s*(?:rb|ribu|k|jt|juta|rupiah))?)[.!]?$/iu;

export function correctedFinanceAmount(text: string): number | undefined {
  const match = correction.exec(withoutIngestedBlocks(text).trim());
  if (!match) return undefined;
  const raw = match[1]!.replace(/^rp\s*/iu, '').trim();
  const parts = /^(\d+(?:\.\d+)*)(?:\s*(rb|ribu|k|jt|juta|rupiah))?$/iu.exec(raw);
  if (!parts || !/^(?:\d+|\d{1,3}(?:\.\d{3})+)$/.test(parts[1]!)) return undefined;
  const number = Number(parts[1]!.replaceAll('.', ''));
  const suffix = parts[2]?.toLocaleLowerCase('id-ID');
  const multiplier = ['rb', 'ribu', 'k'].includes(suffix ?? '') ? 1000
    : ['jt', 'juta'].includes(suffix ?? '') ? 1_000_000 : 1;
  const amount = number * multiplier;
  return Number.isSafeInteger(amount) && amount > 0 && amount <= 2147483647 ? amount : undefined;
}

/** A short correction in one message burst replaces its one known price. */
export function collapseFinanceAmountCorrections(text: string): string {
  if (text.includes('<isi-lampiran')) return text;
  const lines = text.split('\n');
  const output: string[] = [];
  for (const line of lines) {
    const previous = output.at(-1);
    const replacement = correction.exec(line.trim());
    if (previous && replacement && correctedFinanceAmount(line) !== undefined &&
      /\b(?:beli|bayar|makan|minum|jajan|catat|catatin|catatkan|pengeluaran|pemasukan|record|spent|paid)\b/iu.test(previous)) {
      const prices = [...previous.matchAll(amountToken)];
      if (prices.length === 1) {
        output[output.length - 1] = previous.slice(0, prices[0]!.index) + replacement[1] +
          previous.slice(prices[0]!.index! + prices[0]![0].length);
        continue;
      }
    }
    output.push(line);
  }
  return output.join('\n');
}
