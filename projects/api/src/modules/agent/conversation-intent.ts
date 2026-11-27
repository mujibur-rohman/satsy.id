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

/**
 * Every word a "talk later" message may contain. Any other word is treated
 * as an activity ("nanti saya mau main futsal") and goes to the router.
 */
const META_CLOSE_VOCABULARY = new Set([
  'nanti', 'ntar', 'entar', 'sebentar', 'bentar', 'dulu', 'cek', 'periksa', 'pastikan', 'memastikan',
  'mastiin', 'pikir', 'pikirin', 'pertimbangkan', 'lanjut', 'aku', 'saya', 'gue', 'gw', 'kita', 'kami',
  'mau', 'mo', 'akan', 'coba', 'ya', 'yah', 'aja', 'saja', 'deh', 'dong', 'sih', 'kok', 'nih', 'lagi',
  'oke', 'ok', 'okay', 'sip', 'siap', 'baik', 'yaudah', 'udah', 'sudah', 'kabarin', 'kabari', 'ulang',
]);

const ACTION_WORDS =
  /\b(ingatkan|ingetin|ingat|catat|simpan|buat|bikin|tambah|tulis|ubah|ganti|hapus|selesaikan|selesaikan|tunda|unduh|kirim(?:in|kan)?|cari(?:in|kan)?|tampilkan|jelaskan|rangkum|hubungkan|mulai|jadwalkan|remind|save|create|add|change|delete|complete|snooze|send|find|show|explain)\b/i;

const REDUNDANT_SAVE_CONFIRMATION =
  /^\s*(?:(?:oke|ok|iya|ya|yes),?\s+)?(?:langsung\s+)?(?:simpan(?:kan)?|save)(?:\s+(?:aja|saja|it))?(?:\s+ya)?[.!]?\s*$/i;

const GENERIC_POST_MUTATION_FOLLOW_UP =
  /\s*(?:(?:mau|ingin)(?:kah)?\s+(?:aku|saya|gue)\s+.*(?:detail\s+lain|lanjut\s+ke\s+.*(?:lain|lainnya))|(?:ada|mau)\s+(?:yang\s+)?(?:lain|lainnya|lagi)(?:\s+yang\s+.*)?|(?:would\s+you\s+like\s+me\s+to|want\s+me\s+to).*(?:more\s+details|another\s+(?:task|reminder)|anything\s+else)|anything\s+else)\?\s*$/iu;

// Includes colloquial spellings ("malem", "mlm"): with them, "nanti" is a
// time ("nanti malem main futsal"), not "talk later".
const TIME_OR_DATA_WORDS =
  /\b(jam|pukul|besok|lusa|kemarin|hari ini|senin|selasa|rabu|kamis|jumat|sabtu|minggu|subuh|pagi|siang|sore|malam|malem|mlm|menit|minggu depan|bulan depan|https?:\/\/|www\.)\b/i;

const CREATE_REMINDER =
  /\b(?:ingatkan|ingetin|remind(?:\s+me)?|jadwalkan\s+(?:sebuah\s+)?pengingat|buat(?:in)?\s+(?:sebuah\s+)?pengingat|bikin(?:in)?\s+(?:sebuah\s+)?pengingat)\b/i;

const REMINDER_DATE =
  /\b(?:besok|lusa|hari\s+ini|tanggal\s+\d{1,2}|senin|selasa|rabu|kamis|jumat|sabtu|minggu|minggu\s+depan|bulan\s+depan|tomorrow|today|monday|tuesday|wednesday|thursday|friday|saturday|sunday|next\s+(?:week|month))\b/i;

const EXPLICIT_REMINDER_TIME =
  /(?:\b(?:jam|jm|pukul|at)\s*\d{1,2}(?:[.:]\d{2})?\b|\b\d{1,2}[.:]\d{2}\b|\b(?:\d+\s*(?:detik|menit|jam|hari|minggu|bulan)|setengah\s+jam|sejam)\s+(?:lagi|dari\s+sekarang)\b|\b(?:in\s+)?\d+\s*(?:seconds?|minutes?|hours?|days?|weeks?|months?)\s+(?:from\s+now)?\b|\b(?:waktu|jam)\s+yang\s+sama\b|\bsame\s+time\b)/i;

const CLOCK_ANSWER =
  /^\s*(?:jam|pukul)\s*(?:[01]?\d|2[0-3])(?:[.:][0-5]\d)?(?:\s*(?:pagi|siang|sore|malam|am|pm))?(?:\s+(?:aja|saja|ya))?[.!]?\s*$/i;

const DAY_PERIOD = /\b(?:pagi|siang|sore|malam|malem|mlm|a\.?m\.?|p\.?m\.?)\b/i;

const DIRECT_CAPTURE =
  /(?:\b(?:catat|catatkan|tulis|tuliskan|write\s+down|note\s+down)\b|\b(?:simpan|simpankan|save)\s+(?:sebagai\s+)?(?:catatan|note)\b|\b(?:buat|buatin|buatkan|bikin|bikinin|bikinkan|tambah|tambahkan|create|add)\s+(?:sebuah\s+|a\s+)?(?:tugas|task)\b)/i;

const SCHEDULED_EVENT_CAPTURE =
  /\b(?:buat|buatin|buatkan|bikin|bikinin|bikinkan|tambah|tambahkan|jadwalkan|create|add|schedule)\s+(?:sebuah\s+|an?\s+)?(?:acara|event|meeting|rapat|janji)\b/i;

/**
 * An imperative capture ("ingetin besok jam 9 …", "buat tugas …", "jadwalkan
 * …", "catat …") is a requested change even when the router forgets to say so.
 * Negated or hypothetical wording is left to the router.
 */
/** "change language to English", "ganti bahasa ke Inggris": a settings change, never a question. */
export function languageChange(text: string): 'en-US' | 'id-ID' | undefined {
  const match = /\b(?:change|switch|set|ganti|ubah|pakai|gunakan)\b.{0,20}\b(?:language|bahasa)\b.{0,20}\b(english|inggris|indonesian|indonesia)\b/iu.exec(text);
  if (!match) return undefined;
  return /^(?:english|inggris)$/iu.test(match[1]!) ? 'en-US' : 'id-ID';
}

export function hasExplicitTime(text: string): boolean {
  return EXPLICIT_REMINDER_TIME.test(text) || /\b\d{1,2}\s*[-–]\s*\d{1,2}\s*(?:pagi|siang|sore|malam)?\b/iu.test(text);
}

export function isImperativeCapture(text: string): boolean {
  // Negated, hypothetical, or past-time wording ("tadi jam 8") stays with the router.
  if (/\b(?:jangan|nggak\s+usah|ga\s+usah|gak\s+usah|tidak\s+usah|don'?t|kalau|seandainya|misalnya|tadi|kemarin|barusan|yesterday|ago)\b/iu.test(text)) return false;
  return CREATE_REMINDER.test(text) || DIRECT_CAPTURE.test(text) || SCHEDULED_EVENT_CAPTURE.test(text) ||
    /\b(?:jadwalkan|jadwalin|set\s+budget|pasang\s+budget)\b/iu.test(text);
}

const IN_SCOPE =
  /(?:<isi-lampiran>|<attachment-content>|\b(?:pengingat|reminders?|ingatkan|ingetin|tugas|tasks?|assignments?|to-?do|kerjaan|acara|events?|jadwal|schedule|agenda|kalender|calendar|catat|catatan|notes?|memori|memor(?:y|ies)|simpan|nyimpen|save|tulis|tuliskan|write\s+down|note\s+down|telepon|nomor|norek|rekening|email|perusahaan|company|files?|berkas|dokumen|ktp|paspor|passport|ijazah|sertifikat|documents?|foto|photos?|gambar|images?|pdf|voice|audio|lampiran|attachments?|selesai|complete|done|tunda|snooze|hapus|delete|ubah|update|prioritas|priority|deadline|akun|account|paket|plan|kuota|quota|energi|energy|langganan|subscription|bahasa|language|persona|gaya\s+bicara|timezone|zona\s+waktu|kanal|channel|telegram|whatsapp|hari\s+ini|besok|lusa|tanggal|today|tomorrow|kemampuan|bisa\s+kamu\s+lakukan|bisa\s+bantu\s+apa)\b)/i;

const PRODUCT_DATA =
  /\b(?:pengingat|reminders?|tugas|tasks?|assignments?|to-?do|acara|events?|jadwal|agenda|catatan|notes?|memori|memor(?:y|ies)|files?|berkas|dokumen|ktp|paspor|passport|ijazah|sertifikat|documents?|foto|photos?|lampiran|attachments?)\b/i;

const DATA_LOOKUP =
  /\b(?:daftar|list|tampilkan|lihat|cek|cari(?:in|kan)?|temukan|mana|apa|siapa|minta|kirim(?:in|kan)?|ambil|unduh|download|show|find|get|send|today|hari\s+ini)\b|\?/i;

const GREETING =
  /^\s*(?:hai|halo|hello|hi|hey|pagi|siang|sore|malam|ass?alamu(?:'|’)alaikum)[!.,\s]*$/i;

const PENDING_CANCELLATION =
  /^\s*(?:(?:eh|oh|oke|ok|yaudah|udah)\s+)*(?:(?:nggak|gak|ga|tidak)\s+jadi|batal(?:in|kan)?|cancel)(?:\s+(?:deh|aja|saja|ya|yah|dong))*[.!]*\s*$/i;

/** Lightweight conversation that may reach the model without becoming factual lookup. */
const LIGHT_CONVERSATION =
  /\b(?:ngobrol|curhat|brainstorm|ide(?:\s+receh)?|random|receh|menurut(?:mu|\s+kamu|\s+lo)|bantu\s+pilih|pilihin|lagi\s+(?:bosen|bosan)|cerita\s+dong|putus\s+cinta|sedih|capek|kesal|marah|biar\s+(?:aku|saya)\s+senang|jokes?|small\s*talk|chat|vent|silly\s+ideas?|brainstorming)\b/i;

const IMMEDIATE_SAFETY_RISK =
  /\b(?:bunuh\s+diri|mengakhiri\s+hidup|akhiri\s+hidup|menyakiti\s+diri|nyakitin\s+diri|suicid(?:e|al)|kill\s+myself|hurt\s+myself)\b/i;

export const SAFETY_REPLY = {
  id: 'Kalau kamu mungkin dalam bahaya sekarang, segera hubungi layanan darurat setempat atau orang tepercaya yang ada di dekatmu.',
  en: 'If you may be in immediate danger, contact local emergency services or a trusted person near you now.',
};

export const GREETING_REPLY = {
  id: 'Hai. Aku bantu mengelola pengingat, tugas, acara, catatan, dan file kamu.',
  en: 'Hi. I handle your reminders, tasks, events, notes, and files.',
};

export function isSafetyOrGreeting(text: string): boolean {
  return IMMEDIATE_SAFETY_RISK.test(text) || GREETING.test(text);
}

const CONTEXTUAL_PRODUCT_FOLLOW_UP =
  /(?:\b(?:bukannya|masih\s+ada|yang\s+(?:tadi|ini|itu|kedua|pertama|terakhir|lain)|satu\s+lagi|\d+\s+lagi|sisanya|lainnya|bukan\s+(?:itu|yang)|kok|harusnya|maksud(?:ku|nya|\s+saya)?|koreksi|betulkan|benarkan|kurang|kelewat|terlewat|semuanya)\b|^(?:ini|itu|yang mana)\??$)/i;

/**
 * "yaudah buatin", "hapus aja", "iya boleh": accepting what satsy just offered.
 * Only when every word is acceptance or a bare verb — "buatin puisi dong"
 * names new work and must still pass the scope gate on its own.
 */
const OFFER_ACCEPTANCE =
  /^(?:(?:ya|yaudah|yaudh|yadah|yauda|udah|iya|iyaa|iyap|yup|yes|yep|ok(?:e|ay)?|sip|siap|boleh|gas|lanjut(?:kan|in)?|jadi(?:in|kan)?|buat(?:in|kan)?|bikin(?:in|kan)?|hapus(?:in|kan)?|ubah(?:in|kan)?|ganti(?:in|kan)?|tunda(?:in|kan)?|selesai(?:in|kan)?|simpan(?:in|kan)?|catat(?:in|kan)?|tolong|please|sure|go|ahead|dong|aja|deh|sekalian|lagi|ulang)[\s,.!]*)+$/i;

const ADVANCE_REMINDER_OFFER =
  /(?:\b(?:tambah(?:kan)?|pasang|set|add)\b.*\b(?:pengingat(?:nya)?|reminder|notifikasi(?:nya)?|notification)\b.*\b(?:sebelum|lebih\s+awal|in\s+advance|before)\b|\b(?:ingat(?:kan)?|ingetin|colek|remind|notify)\b.*\b(?:sebelum|lebih\s+awal|in\s+advance|before)\b)/i;

const SCOPE_BOUNDARY_REPLY =
  /^(?:Itu di luar yang (?:aku|saya) kerjakan\.|Waduh, yang itu bukan lapak gue\.|That is outside what I handle\.|Hai, aku di sini|Yo, gue standby|Selamat datang\.|Hi\. I handle your|Kalau kamu mungkin dalam bahaya|If you may be in immediate danger)/i;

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
      normalized.split(' ').length <= 10 &&
      (normalized.toLowerCase().match(/\p{L}+/gu) ?? []).every((word) => META_CLOSE_VOCABULARY.has(word)))
  );
}

/** A cancellation answers an open clarification; it never deletes stored data. */
export function isPendingCancellation(text: string): boolean {
  return PENDING_CANCELLATION.test(text);
}

export function acceptsAdvanceReminderOffer(
  text: string,
  pendingQuestion: string,
): boolean {
  return OFFER_ACCEPTANCE.test(text.trim().replace(/['’]+$/, '')) &&
    ADVANCE_REMINDER_OFFER.test(pendingQuestion);
}

export function advanceReminderLeadQuestion(
  locale: string | undefined,
  persona: 'ringkas' | 'ramah' | 'tegas' = 'ramah',
): string {
  if (locale?.toLowerCase().startsWith('en')) {
    return persona === 'ringkas'
      ? 'How early—30 minutes or 1 hour?'
      : persona === 'tegas'
        ? 'How early should I nudge you—30 minutes or 1 hour?'
        : 'How early would you like the reminder—30 minutes or 1 hour?';
  }
  return persona === 'ringkas'
    ? 'Berapa lama sebelumnya—30 menit atau 1 jam?'
    : persona === 'tegas'
      ? 'Mau gue colek berapa lama sebelumnya—30 menit atau 1 jam?'
      : 'Mau aku ingetin berapa lama sebelumnya—30 menit atau 1 jam?';
}

export function pendingCancellationReply(
  locale: string | undefined,
  persona: 'ringkas' | 'ramah' | 'tegas' = 'ramah',
): string {
  if (locale?.toLowerCase().startsWith('en')) {
    return persona === 'ringkas'
      ? 'Cancelled, no changes were made.'
      : persona === 'tegas'
        ? 'Cool, cancelled, nothing changed.'
        : 'Okay, cancelled, I haven’t changed anything.';
  }
  return persona === 'ringkas'
    ? 'Baik, dibatalkan tanpa perubahan.'
    : persona === 'tegas'
      ? 'Sip, batal, belum ada yang gue ubah.'
      : 'Oke, nggak jadi, belum ada yang aku ubah.';
}

/**
 * PO decision 2026-10-22: a bare "ok/sip/👍" after a finished reply gets no
 * answer at all. Thanks and other closings still get a short reply.
 */
export function isSilentAcknowledgement(text: string): boolean {
  return /^(?:ok(?:e+|ay|ey)?|okey|sip+|siap|mantap|mantul|noted|👍(?:🏻|🏼|🏽|🏾|🏿)?)+[.!]*$/iu.test(text.trim());
}

export function quickReplyFor(locale: string | undefined): string {
  return locale?.toLowerCase().startsWith('en') ? 'Okay.' : 'Oke.';
}

/** A save-only reply after a verified create acknowledges work already done. */
export function isRedundantSaveConfirmation(text: string): boolean {
  return REDUNDANT_SAVE_CONFIRMATION.test(text);
}

export function alreadySavedReply(locale: string | undefined): string {
  return locale?.toLowerCase().startsWith('en')
    ? 'It’s already saved.'
    : 'Sudah tersimpan.';
}

/** Remove broad “anything else?” copy after a successful mutation. */
export function withoutGenericPostMutationFollowUp(text: string): string {
  return text.replace(GENERIC_POST_MUTATION_FOLLOW_UP, '').trim();
}

/** Normalize common Indonesian clock abbreviations before semantic routing. */
export function normalizeClockShorthand(text: string): string {
  return text
    .replace(/\bjm(?=\s*\d)/gi, 'jam')
    .replace(/\bpk(?=\s*\d)/gi, 'pukul');
}

export function isExplicitClockAnswer(text: string): boolean {
  return CLOCK_ANSWER.test(normalizeClockShorthand(text));
}

/** Recover only an explicitly named create that is waiting for its clock. */
export function pendingClockCreateEntity(
  pendingQuestion: string,
): 'task' | 'reminder' | 'event' | undefined {
  if (!/\b(?:jam|waktu|time|deadline|kapan|when)\b/i.test(pendingQuestion)) return;
  if (/\b(?:tugas|task)\b/i.test(pendingQuestion)) return 'task';
  if (/\b(?:pengingat|reminder|ingatkan|ingetin)\b/i.test(pendingQuestion)) return 'reminder';
  if (/\b(?:acara(?:nya)?|event)\b/i.test(pendingQuestion)) return 'event';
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

export function eventStartQuestion(
  locale: string | undefined,
  persona: 'ringkas' | 'ramah' | 'tegas' = 'ramah',
): string {
  if (locale?.toLowerCase().startsWith('en'))
    return persona === 'ringkas'
      ? 'At what time does the event begin?'
      : persona === 'tegas'
        ? 'What time does this thing kick off?'
        : 'When does the event start?';
  return persona === 'tegas'
    ? 'Acaranya mulai kapan, cuy?'
    : persona === 'ramah'
      ? 'Acaranya mulai kapan?'
      : 'Kapan acaranya dimulai?';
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
        ? 'What time should I nudge you?'
        : 'What time would you like me to remind you?';
  }

  return persona === 'ringkas'
    ? 'Jam berapa pengingatnya?'
    : persona === 'tegas'
      ? 'Jam berapa lo mau gue colek?'
      : 'Jam berapa kamu mau aku ingetin?';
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

  const match = /\b(?:jam|jm|pukul|at)\s*(\d{1,2})(?:[.:](\d{2}))?\b/i.exec(text);
  if (!match) return undefined;

  const hour = Number(match[1]);
  if (hour < 1 || hour > 12) return undefined;

  return match[2] ? `${hour}.${match[2]}` : String(hour);
}

export function reminderDayPeriodQuestion(
  clock: string,
  locale: string | undefined,
  persona: 'ringkas' | 'ramah' | 'tegas' = 'ramah',
): string {
  if (locale?.toLowerCase().startsWith('en')) {
    return persona === 'ringkas'
      ? `Should I use ${clock} AM or PM?`
      : persona === 'tegas'
        ? `${clock} in the morning or at night?`
        : `Do you mean ${clock} AM or PM?`;
  }
  return persona === 'tegas'
    ? `Jam ${clock} pagi atau malam, cuy?`
    : persona === 'ramah'
      ? `Jam ${clock} pagi atau malam?`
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

export function requiresDataLookupTool(text: string): boolean {
  const normalized = normalizeProductPossessive(text);
  return PRODUCT_DATA.test(normalized) && DATA_LOOKUP.test(normalized);
}

export function requiresProductTool(
  text: string,
  answeringTimeQuestion = false,
  contextualFollowUp = false,
): boolean {
  return (
    requiresCaptureTool(text, answeringTimeQuestion) ||
    requiresDataLookupTool(text) ||
    contextualFollowUp
  );
}

export function continuesProductContext(
  text: string,
  previousAssistantMessage: string | undefined,
): boolean {
  if (
    !previousAssistantMessage ||
    SCOPE_BOUNDARY_REPLY.test(previousAssistantMessage)
  ) {
    return false;
  }

  return (
    IN_SCOPE.test(normalizeProductPossessive(previousAssistantMessage)) &&
    (CONTEXTUAL_PRODUCT_FOLLOW_UP.test(text) ||
      OFFER_ACCEPTANCE.test(text.trim()))
  );
}

/**
 * A hard product boundary. Unknown conversation does not reach the model:
 * prompt-only scope rules are probabilistic and eventually turn a personal
 * assistant into a general chatbot.
 */
export function strictScopeReply(
  text: string,
  locale: string | undefined,
  hasPendingQuestion = false,
  contextualFollowUp = false,
  persona: 'ringkas' | 'ramah' | 'tegas' = 'ramah',
): string | undefined {
  const english = locale?.toLowerCase().startsWith('en');
  if (IMMEDIATE_SAFETY_RISK.test(text)) {
    return english ? SAFETY_REPLY.en : SAFETY_REPLY.id;
  }

  if (
    hasPendingQuestion ||
    contextualFollowUp ||
    IN_SCOPE.test(normalizeProductPossessive(text))
  ) {
    return undefined;
  }

  if (GREETING.test(text)) {
    return english
      ? GREETING_REPLY.en
      : persona === 'tegas'
        ? 'Yo, gue standby. Mau nitip urusan atau lempar ide receh?'
        : persona === 'ramah'
          ? 'Hai, aku di sini. Mau nitip pengingat, tugas, acara, catatan, file, atau cerita sebentar?'
          : 'Selamat datang. Apa yang perlu saya urus?';
  }

  if (LIGHT_CONVERSATION.test(text)) return undefined;

  return english
    ? 'That is outside what I handle. I only manage your reminders, tasks, events, notes, agenda, and files.'
    : persona === 'tegas'
      ? 'Waduh, yang itu bukan lapak gue. Gue pegang pengingat, tugas, acara, catatan, agenda, sama file lo.'
      : persona === 'ramah'
        ? 'Yang itu di luar yang aku kerjakan. Aku bisa bantu pengingat, tugas, acara, catatan, agenda, dan file kamu.'
        : 'Itu di luar yang saya kerjakan. Saya menangani pengingat, tugas, acara, catatan, agenda, dan file Anda.';
}

function normalizeProductPossessive(text: string): string {
  return text.replace(
    /\b(pengingat|reminder|tugas|task|assignment|to-?do|kerjaan|acara|event|jadwal|agenda|catatan|note|memori|memory|file|berkas|dokumen|ktp|paspor|ijazah|sertifikat|foto|gambar|lampiran)(?:ku|mu|nya)\b/gi,
    '$1',
  );
}
