import { toOffsetIso } from './local-time.js';

/**
 * Product decision (2026-10-24): a clock without pagi/siang/sore/malam is not
 * asked about. It becomes the nearest sensible time, and the confirmation card
 * names that time so the user can correct it.
 *
 * - Today (no day named): the earliest of h.00 and (h+12).00 still ahead.
 * - Another day (besok, lusa, a weekday or date): 6–11 → morning, 12 → noon,
 *   1–5 → afternoon (13–17).
 *
 * The result is handed to the router and the agent as a fact, so neither
 * model has to decide (and neither can ask) on its own.
 */

const DAY_PERIOD = /\b(?:pagi|siang|sore|malam|malem|subuh|dini\s+hari|tengah\s+malam|am|pm|a\.m\.|p\.m\.)\b/iu;
const OTHER_DAY = /\b(?:besok|bsk|lusa|isukan|enjing|sesuk|besuk|minggu\s+depan|senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|tanggal|tgl|tomorrow|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b|\b\d{1,2}[/-]\d{1,2}\b|\b\d{1,2}\s+(?:jan|feb|mar|apr|mei|jun|jul|agu|ags|sep|okt|nov|des)[a-z]*\b/iu;
const BARE_CLOCK = /\b(?:jam|jm|pukul)\s*(\d{1,2})(?:[.:](\d{2}))?(?!\s*(?:lagi|sebelum|sebelumnya|kemudian|an\b))(?![\d.:])/giu;

export interface ClockHint {
  /** The words the user wrote, e.g. "jam 9". */
  phrase: string;
  /** 24-hour clock, e.g. "09.00". */
  clock: string;
  /** Local timestamp when the day is today; otherwise undefined. */
  at?: string;
  /** Which day a 24-hour clock with no day named falls on. */
  day?: 'today' | 'tomorrow';
}

const pad = (n: number) => String(n).padStart(2, '0');

function localParts(now: Date, timezone: string): { hour: number; minute: number } {
  const local = toOffsetIso(now, timezone);
  return { hour: Number(local.slice(11, 13)), minute: Number(local.slice(14, 16)) };
}

/**
 * `context` is the user's earlier request when this message answers a
 * question ("besok pawai" → "jam 8"), so its day still counts.
 */
export function resolveBareClocks(text: string, now: Date, timezone: string, context = ''): ClockHint[] {
  // A past moment ("tadi jam 8") is not a time to schedule; leave it to the model.
  if (DAY_PERIOD.test(text) || /\b(?:tadi|kemarin|barusan|yesterday|ago)\b/iu.test(text)) return [];
  const otherDay = OTHER_DAY.test(text) || OTHER_DAY.test(context);
  const current = localParts(now, timezone);
  const nowMinutes = current.hour * 60 + current.minute;
  const hints: ClockHint[] = [];
  for (const match of text.matchAll(BARE_CLOCK)) {
    const hour = Number(match[1]);
    const minute = Number(match[2] ?? 0);
    if (minute > 59 || hour > 23) continue;
    // A 24-hour clock is already unambiguous; only the day may be missing.
    if (hour === 0 || hour > 12) {
      if (otherDay) continue;
      const ahead = hour * 60 + minute > nowMinutes;
      hints.push({ phrase: match[0].trim(), clock: `${pad(hour)}.${pad(minute)}`, day: ahead ? 'today' : 'tomorrow' });
      continue;
    }
    let resolved: number;
    let at: string | undefined;
    if (otherDay) {
      resolved = hour === 12 ? 12 : hour <= 5 ? hour + 12 : hour;
    } else {
      const morning = (hour === 12 ? 12 : hour) * 60 + minute;
      const evening = (hour === 12 ? 0 : hour + 12) * 60 + minute;
      const candidates = [morning, evening].filter((m) => m > nowMinutes).sort((a, b) => a - b);
      const pick = candidates[0];
      if (pick === undefined) {
        // Both passed today: the next morning occurrence, tomorrow.
        resolved = hour === 12 ? 12 : hour;
      } else {
        resolved = Math.floor(pick / 60) % 24;
        const day = toOffsetIso(now, timezone).slice(0, 10);
        at = `${day} ${pad(resolved)}.${pad(minute)}`;
      }
    }
    hints.push({ phrase: match[0].trim(), clock: `${pad(resolved)}.${pad(minute)}`, ...(at ? { at } : {}) });
  }
  return hints;
}

export function clockHintText(hints: ClockHint[], english: boolean): string | undefined {
  if (!hints.length) return undefined;
  const dayLabel = (h: ClockHint) => h.day === 'tomorrow' ? (english ? 'tomorrow' : 'besok')
    : h.at || h.day === 'today' ? (english ? 'today' : 'hari ini') : undefined;
  const items = hints.map((h) => `"${h.phrase}" = ${h.clock}${dayLabel(h) ? ` (${dayLabel(h)})` : ''}`);
  return english
    ? `Resolved clock times (product rule, authoritative): ${items.join('; ')}. Use these exact times; do not ask AM/PM or morning/evening. The confirmation shows the time, so the user can correct it.`
    : `Tafsiran jam (aturan produk, wajib dipakai): ${items.join('; ')}. Pakai jam ini apa adanya; jangan tanya pagi atau malam. Kartu konfirmasi menyebut jamnya, jadi pengguna bisa mengoreksi.`;
}
