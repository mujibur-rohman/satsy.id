import { offsetMinutes, toOffsetIso } from './local-time.js';

export interface ClearSchedule {
  kind: 'reminder' | 'event';
  title: string;
  dueAt: string;
  endsAt: string | null;
  leadMinutes: number | null;
}

/** Resolve only explicit local day + daypart + clock combinations. */
export function clearSchedule(text: string, now: Date, timeZone: string): ClearSchedule | undefined {
  const match = /^(?:(?:tolong\s+)?(ingatkan|ingetin)(?:\s+(?:aku|saya|gue))?\s+)?(besok\s+(?:pagi|siang|sore|malam|malem|mlm)|nanti\s+(?:malam|malem|mlm)|(?:malam|malem|mlm)\s+ini)\s+(.+?)\s+(?:jam|pukul)\s+(\d{1,2})(?:[.:]([0-5]\d))?(?:\s*(?:pagi|siang|sore|malam|malem|mlm|wib))?[.!]?$/iu.exec(text.trim());
  if (!match) return undefined;
  const day = match[2]!.toLocaleLowerCase('id-ID');
  // "malam ini" names its daypart first; "malem"/"mlm" are colloquial "malam".
  const period = /\b(pagi|siang|sore)\b/u.exec(day)?.[1] ?? 'malam';
  const rawHour = Number(match[4]);
  const minute = Number(match[5] ?? '0');
  let hour: number;
  if (period === 'malam') hour = rawHour >= 6 && rawHour <= 11 ? rawHour + 12 : rawHour;
  else if (period === 'siang') hour = rawHour >= 1 && rawHour <= 5 ? rawHour + 12 : rawHour;
  else if (period === 'sore') hour = rawHour >= 3 && rawHour <= 6 ? rawHour + 12 : rawHour;
  else hour = rawHour;
  const valid = period === 'malam' ? hour >= 18 && hour <= 23
    : period === 'siang' ? hour >= 11 && hour <= 17
      : period === 'sore' ? hour >= 15 && hour <= 18
        : hour >= 1 && hour <= 11;
  if (!valid) return undefined;
  const title = match[3]!.trim().replace(/\s+/gu, ' ')
    .replace(/\bjem+p+ut\b/iu, 'jemput');
  if (title.length < 3 || title.length > 200 || /[?]/u.test(title) ||
    /^(?:jangan|ga|gak|nggak|tidak)\b/iu.test(title)) return undefined;
  const localDay = toOffsetIso(now, timeZone).slice(0, 10);
  const calendar = new Date(`${localDay}T12:00:00Z`);
  if (day.startsWith('besok')) calendar.setUTCDate(calendar.getUTCDate() + 1);
  const targetDay = calendar.toISOString().slice(0, 10);
  const localAsUtc = Date.parse(`${targetDay}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00Z`);
  let due = new Date(localAsUtc);
  for (let attempt = 0; attempt < 3; attempt += 1) {
    due = new Date(localAsUtc - offsetMinutes(due, timeZone) * 60_000);
  }
  if (due <= now) return undefined;
  const kind = match[1] ? 'reminder' : /\b(?:meeting|rapat)\b/iu.test(title) ? 'event' : 'reminder';
  const needsTravel = /\b(?:jemp+ut|antar|berangkat|pergi|meeting|rapat)\b/iu.test(title);
  return {
    kind,
    title: title[0]!.toLocaleUpperCase('id-ID') + title.slice(1),
    dueAt: toOffsetIso(due, timeZone),
    endsAt: kind === 'event' ? toOffsetIso(new Date(due.getTime() + 60 * 60_000), timeZone) : null,
    leadMinutes: needsTravel && due.getTime() - now.getTime() > 30 * 60_000 ? 30 : null,
  };
}

/** A bare approval can only complete the immediately preceding request. */
export function confirmsSchedule(question: string, schedule: ClearSchedule): boolean {
  if (!/\b(?:benar|betul|konfirmasi|confirm|pengingat|acara|undangan|meeting|rapat|jam|pukul)\b/iu.test(question)) return false;
  const subject = schedule.title.toLocaleLowerCase('id-ID').split(/\s+/u)
    .filter((word) => !['meeting', 'rapat', 'dengan', 'sama', 'untuk', 'jemput'].includes(word))
    .at(-1);
  return !!subject && question.toLocaleLowerCase('id-ID').includes(subject);
}
