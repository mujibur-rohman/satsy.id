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
