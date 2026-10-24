/**
 * Mechanical chat-format rules (docs/qa/test-case-chat.md §2) applied after the
 * model writes its reply. The prompt asks for the same shape, but small models
 * drift; anything that can be fixed without understanding the text is fixed
 * here so every reply reads the same on WhatsApp and Telegram.
 */

const LIST_DEFAULT = 7;

const numbered = /^(\d+)[.)]\s+/u;
const bullet = /^\s*[•\-–]\s+/u;

/** "1)" → "1.", and a run of two or more bullets → "1.", "2.", ... */
function numberLists(lines: string[]): string[] {
  const out = [...lines];
  for (let i = 0; i < out.length; i += 1) {
    out[i] = out[i]!.replace(/^(\d+)\)\s+/u, '$1. ');
  }
  for (let i = 0; i < out.length; i += 1) {
    if (!bullet.test(out[i]!)) continue;
    let end = i;
    while (end + 1 < out.length && bullet.test(out[end + 1]!)) end += 1;
    if (end > i) {
      for (let n = i; n <= end; n += 1) out[n] = `${n - i + 1}. ${out[n]!.replace(bullet, '')}`;
    }
    i = end;
  }
  return out;
}

/** "09:00" → "09.00" in Indonesian replies, leaving URLs and longer clocks alone. */
function indonesianClock(line: string): string {
  if (/https?:\/\//u.test(line)) return line;
  return line.replace(/(?<![\d:/])([01]?\d|2[0-3]):([0-5]\d)(?![\d:])/gu, '$1.$2');
}

/**
 * A list introduced by a plain line ending in ":" gets that line as its bold
 * heading, followed by the blank line the format requires.
 */
function headingForList(lines: string[]): string[] {
  const firstText = lines.findIndex((line) => line.trim() !== '');
  if (firstText < 0) return lines;
  const intro = lines[firstText]!.trim();
  if (/^\*[^*]+\*$/u.test(intro) || !intro.endsWith(':') || intro.length > 80 || /[.!?]\s/u.test(intro)) return lines;
  const next = lines.slice(firstText + 1).find((line) => line.trim() !== '');
  if (!next || !numbered.test(next)) return lines;
  const rest = lines.slice(firstText + 1);
  while (rest[0]?.trim() === '') rest.shift();
  return [...lines.slice(0, firstText), `*${intro.slice(0, -1).trim()}*`, '', ...rest];
}

/** Lists longer than the default page keep 7 items and say how many exist. */
function pageList(lines: string[], english: boolean): string[] {
  const indices = lines.map((line, i) => (numbered.test(line) ? i : -1)).filter((i) => i >= 0);
  if (indices.length <= LIST_DEFAULT) return lines;
  const startsAtOne = Number(lines[indices[0]!]!.match(numbered)![1]) === 1;
  if (!startsAtOne) return lines;
  const cut = indices[LIST_DEFAULT]!;
  const last = indices.at(-1)!;
  // Keep continuation lines of the last listed item, drop the remaining items.
  let resume = last + 1;
  while (resume < lines.length && lines[resume]!.trim() !== '') resume += 1;
  const note = english
    ? `Showing ${LIST_DEFAULT} of ${indices.length}. Ask for the rest to see more.`
    : `Menampilkan ${LIST_DEFAULT} dari ${indices.length}. Bilang "lanjut" kalau mau lihat sisanya.`;
  return [...lines.slice(0, cut), '', note, ...lines.slice(resume)];
}

/**
 * A model-written card sometimes bolds the item name or repeats it inside a
 * field ("Isi: Nomor rekening BCA: ••••7890"). Line 3 is the name, plain.
 */
function tidyCard(input: string[]): string[] {
  // "*Ada dua tugas *Laporan* yang belum selesai*" is one heading, not three
  // bold runs: drop the inner asterisks so channels render it as bold.
  const lines = [...input];
  const heading = /^\*(.+)\*$/u.exec(lines[0] ?? '');
  if (heading && heading[1]!.includes('*')) lines[0] = `*${heading[1]!.replaceAll('*', '')}*`;
  if (!/^\*[^*]+\*$/u.test(lines[0] ?? '') || lines[1] !== '' || !lines[2]) return lines;
  const out = [...lines];
  out[2] = out[2]!.replace(/^\*([^*]+)\*$/u, '$1');
  const name = out[2]!.trim().toLocaleLowerCase('id-ID');
  for (let i = 3; i < out.length; i += 1) {
    const field = /^(.*?:\s)(.+?):\s(.+)$/u.exec(out[i]!);
    if (field && field[2]!.trim().toLocaleLowerCase('id-ID') === name) out[i] = `${field[1]}${field[3]}`;
  }
  return out;
}

export interface ReplyFormatOptions {
  locale?: string | null;
  /** The user asked for everything (or an explicit count), so no paging. */
  showAll?: boolean;
}

export function tidyReplyFormat(text: string, options: ReplyFormatOptions = {}): string {
  if (!text.trim()) return text;
  const english = options.locale === 'en-US';
  let lines = text.split('\n').map((line) => line.replace(/[ \t]+$/u, ''));
  lines = numberLists(lines);
  if (!english) lines = lines.map(indonesianClock);
  lines = headingForList(lines);
  lines = tidyCard(lines);
  if (!options.showAll) lines = pageList(lines, english);
  return lines.join('\n').replace(/\n{3,}/gu, '\n\n');
}

/** Requests that ask for every item, the rest, or an explicit number of items. */
export function asksForAll(text: string): boolean {
  return /\b(?:semua(?:nya)?|seluruh(?:nya)?|sisanya|lanjut(?:kan|in)?|all|everything|the rest)\b|\b\d+\s+(?:pengingat|tugas|acara|catatan|file|transaksi|reminders?|tasks?|events?|notes?)\b/iu
    .test(text);
}
