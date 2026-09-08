/**
 * Detects low-risk conversational turns that do not contain work for satsy.
 * This is deliberately category-based rather than a list of exact phrases:
 * Indonesian users vary the wording of acknowledgements heavily.
 */

const MAX_SOCIAL_MESSAGE_LENGTH = 120;

const ACKNOWLEDGEMENT_WORDS =
  /\b(oke|ok|okay|sip|siap|baik|paham|ngerti|jelas|noted|deal|mantap|makasih|terima kasih|thanks|thank you)\b/i;

const META_CONVERSATION_WORDS =
  /\b(nanti|sebentar|dulu|cek|periksa|pastikan|memastikan|mastiin|pikir|pertimbangkan|lanjut)\b/i;

const ACTION_WORDS =
  /\b(ingatkan|ingetin|ingat|catat|simpan|buat|bikin|tambah|tulis|ubah|ganti|hapus|selesaikan|selesaikan|tunda|unduh|kirim|cari|tampilkan|jelaskan|rangkum|hubungkan|mulai|jadwalkan|remind|save|create|add|change|delete|complete|snooze|send|find|show|explain)\b/i;

const TIME_OR_DATA_WORDS =
  /\b(jam|pukul|besok|lusa|kemarin|hari ini|senin|selasa|rabu|kamis|jumat|sabtu|minggu|pagi|siang|sore|malam|menit|minggu depan|bulan depan|https?:\/\/|www\.)\b/i;

const CREATE_REMINDER =
  /\b(?:ingatkan|ingetin|remind(?:\s+me)?|jadwalkan\s+(?:sebuah\s+)?pengingat|buat(?:in)?\s+(?:sebuah\s+)?pengingat|bikin(?:in)?\s+(?:sebuah\s+)?pengingat)\b/i;

const REMINDER_DATE =
  /\b(?:besok|lusa|hari\s+ini|tanggal\s+\d{1,2}|senin|selasa|rabu|kamis|jumat|sabtu|minggu|minggu\s+depan|bulan\s+depan|tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+(?:week|month))\b/i;

const EXPLICIT_REMINDER_TIME =
  /(?:\b(?:jam|pukul|at)\s*\d{1,2}(?:[.:]\d{2})?\b|\b\d{1,2}[.:]\d{2}\b|\b(?:\d+\s*(?:detik|menit|jam|hari|minggu|bulan)|setengah\s+jam|sejam)\s+(?:lagi|dari\s+sekarang)\b|\b(?:in\s+)?\d+\s*(?:seconds?|minutes?|hours?|days?|weeks?|months?)\s+(?:from\s+now)?\b|\b(?:waktu|jam)\s+yang\s+sama\b|\bsame\s+time\b)/i;

const DAY_PERIOD = /\b(?:pagi|siang|sore|malam|a\.?m\.?|p\.?m\.?)\b/i;

const DIRECT_CAPTURE =
  /(?:\b(?:catat|catatkan|tulis|tuliskan)\b|\b(?:simpan|simpankan|save)\s+(?:sebagai\s+)?(?:catatan|note)\b|\b(?:buat|buatin|buatkan|bikin|bikinin|bikinkan|tambah|tambahkan|create|add)\s+(?:sebuah\s+|a\s+)?(?:tugas|task|kontak|contact)\b)/i;

const SCHEDULED_EVENT_CAPTURE =
  /\b(?:buat|buatin|buatkan|bikin|bikinin|bikinkan|tambah|tambahkan|jadwalkan|create|add|schedule)\s+(?:sebuah\s+|an?\s+)?(?:acara|event)\b/i;

/**
 * Returns true only for a high-confidence acknowledgement or conversation
 * close. Ambiguous short messages are left for the model, which can use the
 * conversation history to decide whether a task is implied.
 */
export function isConversationClose(text: string): boolean {
  const normalized = text.trim().replace(/\s+/g, ' ');

  if (
    normalized.length === 0 ||
    normalized.length > MAX_SOCIAL_MESSAGE_LENGTH ||
    normalized.includes('?') ||
    /\d/.test(normalized) ||
    TIME_OR_DATA_WORDS.test(normalized) ||
    ACTION_WORDS.test(normalized)
  ) {
    return false;
  }

  return (
    ACKNOWLEDGEMENT_WORDS.test(normalized) ||
    (META_CONVERSATION_WORDS.test(normalized) &&
      normalized.split(' ').length <= 10)
  );
}

export function quickReplyFor(locale: string | undefined): string {
  return locale?.toLowerCase().startsWith('en') ? 'Okay.' : 'Oke.';
}

/**
 * A reminder without a clock cannot ever fire. Catch the high-confidence
 * creation phrases before the model can invent midnight and persist a dead
 * reminder. Ambiguous clocks such as "jam 8" still go to the model so it can
 * ask morning or evening with the surrounding conversation as context.
 */
export function needsReminderTime(text: string): boolean {
  return (
    CREATE_REMINDER.test(text) &&
    REMINDER_DATE.test(text) &&
    !EXPLICIT_REMINDER_TIME.test(text)
  );
}

export function needsEventStart(text: string): boolean {
  return (
    SCHEDULED_EVENT_CAPTURE.test(text) && !EXPLICIT_REMINDER_TIME.test(text)
  );
}

export function eventStartQuestion(locale: string | undefined): string {
  return locale?.toLowerCase().startsWith('en')
    ? 'When does the event start?'
    : 'Acaranya mulai kapan?';
}

export function reminderTimeQuestion(
  locale: string | undefined,
  persona: 'ringkas' | 'ramah' | 'tegas' = 'ramah',
): string {
  const english = locale?.toLowerCase().startsWith('en');

  if (english) {
    return persona === 'ringkas'
      ? 'What time should I set the reminder for?'
      : persona === 'tegas'
        ? 'Choose a time for the reminder.'
        : 'What time would you like me to remind you?';
  }

  return persona === 'ringkas'
    ? 'Jam berapa pengingatnya?'
    : persona === 'tegas'
      ? 'Tentukan jam pengingatnya.'
      : 'Jam berapa kamu mau aku ingatkan?';
}

/** Returns the ambiguous 1–12 clock label, or undefined when it is explicit. */
export function ambiguousReminderClock(
  text: string,
  answeringTimeQuestion = false,
): string | undefined {
  if (
    !answeringTimeQuestion &&
    !CREATE_REMINDER.test(text) &&
    !SCHEDULED_EVENT_CAPTURE.test(text)
  ) {
    return undefined;
  }
  if (DAY_PERIOD.test(text)) {
    return undefined;
  }

  const match = /\b(?:jam|pukul|at)\s*(\d{1,2})(?:[.:](\d{2}))?\b/i.exec(
    text,
  );
  if (!match) return undefined;

  const hour = Number(match[1]);
  if (hour < 1 || hour > 12) return undefined;

  return match[2] ? `${hour}.${match[2]}` : String(hour);
}

export function reminderDayPeriodQuestion(
  clock: string,
  locale: string | undefined,
): string {
  return locale?.toLowerCase().startsWith('en')
    ? `Do you mean ${clock} AM or PM?`
    : `Jam ${clock} pagi atau malam?`;
}

/**
 * Complete reminder captures must produce a tool call. `required` is scoped
 * to the first model turn; after the tool output the model is free to answer.
 */
export function requiresReminderTool(
  text: string,
  answeringTimeQuestion = false,
): boolean {
  if (CREATE_REMINDER.test(text) && EXPLICIT_REMINDER_TIME.test(text)) {
    return true;
  }

  return (
    answeringTimeQuestion &&
    (EXPLICIT_REMINDER_TIME.test(text) || DAY_PERIOD.test(text))
  );
}

export function requiresCaptureTool(
  text: string,
  answeringTimeQuestion = false,
): boolean {
  return (
    requiresReminderTool(text, answeringTimeQuestion) ||
    DIRECT_CAPTURE.test(text) ||
    (SCHEDULED_EVENT_CAPTURE.test(text) && EXPLICIT_REMINDER_TIME.test(text))
  );
}
