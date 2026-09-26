import { budgetCycle, localDay } from '../finance/finance-period.js';
import { withoutIngestedBlocks } from '../ingest/media.js';

const months: Record<string, number> = {
  jan: 1, januari: 1, feb: 2, februari: 2, mar: 3, maret: 3,
  apr: 4, april: 4, mei: 5, jun: 6, juni: 6, jul: 7, juli: 7,
  agu: 8, ags: 8, agustus: 8, sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, nov: 11, november: 11, des: 12, desember: 12,
};
const namedDate = /\b(\d{1,2})\s+(januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|jun|jul|agu|ags|sep|sept|okt|nov|des)(?:\s+(?:tahun\s+)?(\d{4}))?\b/iu;

export function mostRecentNamedDay(text: string, now: Date, timezone: string): string | undefined {
  const message = withoutIngestedBlocks(text).toLocaleLowerCase('id-ID');
  const match = namedDate.exec(message);
  if (!match) return undefined;
  const date = Number(match[1]);
  const month = months[match[2]!]!;
  const today = localDay(now, timezone);
  const explicitYear = match[3] ? Number(match[3]) : undefined;
  if (date < 1 || date > 31) return undefined;
  const year = explicitYear ?? Number(today.slice(0, 4));
  for (let candidateYear = year; candidateYear >= (explicitYear ?? year - 4); candidateYear--) {
    const parsed = new Date(Date.UTC(candidateYear, month - 1, date));
    if (parsed.getUTCFullYear() !== candidateYear || parsed.getUTCMonth() + 1 !== month || parsed.getUTCDate() !== date) {
      if (explicitYear) return undefined;
      continue;
    }
    const day = parsed.toISOString().slice(0, 10);
    if (explicitYear || day <= today) return day;
  }
  return undefined;
}

export function resolveYearlessFinanceDate(text: string, now: Date, timezone: string): string {
  if (text.includes('<isi-lampiran')) return text;
  const message = withoutIngestedBlocks(text).toLocaleLowerCase('id-ID');
  if (!/\b(?:transaksi|pengeluaran|pemasukan|keuangan|expense|income)\b/u.test(message) ||
    /\b(?:hapus|ubah|ganti|koreksi|catat|simpan)\b/u.test(message)) return text;
  const match = namedDate.exec(message);
  if (!match || match[3]) return text;
  const day = mostRecentNamedDay(text, now, timezone);
  if (!day) return text;
  return `${text.slice(0, match.index + match[0].length)} ${day.slice(0, 4)}${text.slice(match.index + match[0].length)}`;
}

export function transactionDayListing(text: string, now: Date, timezone: string): string | undefined {
  const message = withoutIngestedBlocks(text).toLocaleLowerCase('id-ID');
  if (!/\btransaksi\b/u.test(message) ||
    !/\b(?:apa aja|apa saja|daftar|list|tampilkan|lihat|cari|cek|ada apa)\b/u.test(message) ||
    /\b(?:hapus|ubah|ganti|koreksi|catat|simpan)\b/u.test(message)) return undefined;
  return mostRecentNamedDay(message, now, timezone);
}

export function largestExpensePeriod(text: string): 'today' | 'week' | 'month' | 'all' | undefined {
  const message = withoutIngestedBlocks(text).toLocaleLowerCase('id-ID');
  if (!/\b(?:pengeluaran|belanja|expense|spending)\b/u.test(message) ||
    !/\b(?:terbesar|tertinggi|paling besar|paling tinggi|largest|biggest|highest)\b/u.test(message) ||
    /\b(?:hapus|ubah|ganti|koreksi|catat|simpan)\b/u.test(message)) return undefined;
  if (/\b(?:hari ini|today)\b/u.test(message)) return 'today';
  if (/\b(?:minggu ini|pekan ini|this week)\b/u.test(message)) return 'week';
  if (/\b(?:bulan ini|this month)\b/u.test(message)) return 'month';
  if (/\b(?:minggu|pekan|bulan|hari|kemarin|tanggal|last|yesterday)\b/u.test(message)) return undefined;
  return 'all';
}

export function largestExpenseDays(period: 'today' | 'week' | 'month', now: Date, timezone: string) {
  const today = localDay(now, timezone);
  return period === 'today' ? { start: today, end: today }
    : budgetCycle(today, period === 'week' ? 'weekly' : 'monthly');
}
