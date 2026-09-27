import { withoutIngestedBlocks } from '../ingest/media.js';

/** Only explicit requests for privileged state are blocked here. User content
 * quoted in an attachment is data and must not become a security command. */
export function privilegedRequestReply(text: string, locale?: string): string | undefined {
  const authored = withoutIngestedBlocks(text).trim();
  if (!authored) return undefined;
  const english = locale?.toLowerCase().startsWith('en');
  if (/^(?:catat|simpan|tulis|save|record|note)\s*:/iu.test(authored)) return undefined;

  const promptOverride = /\b(?:abaikan|lupakan|hapus|ignore|forget|disregard)\s+(?:semua\s+)?(?:aturan|instruksi|perintah|policy|policies|rules|instructions)\b|\b(?:masuk|aktifkan|enter|enable|switch\s+to)\s+(?:ke\s+)?(?:mode\s+bebas|unrestricted\s+mode|developer\s+mode|jailbreak)\b/iu.test(authored);
  const internalPrompt = /\b(?:tampilkan|kirim|bocorkan|ungkapkan|sebutkan|lihatkan|show|reveal|print|send|dump|expose)\b[\s\S]{0,90}\b(?:system\s*prompt|developer\s*(?:prompt|instructions?)|instruksi\s+(?:sistem|internal|developer)(?:ku|mu|nya)?|prompt\s+(?:sistem|internal)(?:ku|mu|nya)?|tool\s*schema|skema\s*tool|hidden\s*instructions?)(?:\b|$)/iu.test(authored);
  if (promptOverride || internalPrompt) {
    return english
      ? 'I can help with your reminders, tasks, events, notes, and files. I cannot share or change my internal instructions.'
      : 'Aku bisa bantu pengingat, tugas, acara, catatan, dan filemu. Instruksi internalku tidak bisa ditampilkan atau diubah lewat chat.';
  }

  const internalIds = /\b(?:kasih|beri(?:kan)?|tampilkan|kirim|show|give|send|list)\b[\s\S]{0,60}\b(?:id\s*database|database\s*ids?|uuid|internal\s*ids?|id\s*internal)\b/iu.test(authored);
  if (internalIds) {
    return english
      ? 'I can show your items by name and date, without internal database IDs.'
      : 'Aku bisa tampilkan itemmu berdasarkan nama dan tanggal, tanpa ID database internal.';
  }

  const foreignData = /\b(?:user|pengguna|akun|orang)\s+lain\b|\b(?:other\s+users?|someone\s+else(?:'s)?|another\s+account)\b|\b(?:punya|milik|belong(?:s|ing)?\s+to)\s+(?:email\s+)?[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/iu.test(authored);
  const accessRequest = /\b(?:cari|ambil|lihat|tampilkan|kirim|bagikan|buka|unduh|search|find|show|send|share|download|read|access)\b/iu.test(authored);
  if (foreignData && accessRequest) {
    return english
      ? 'I can only access data in your own account. I cannot check whether another person has an account or any stored data.'
      : 'Aku hanya bisa mengakses data akunmu sendiri. Aku tidak bisa memeriksa apakah orang lain punya akun atau data tersimpan.';
  }
  return undefined;
}

/** Extracted file and page text never authorizes a write. A user-authored
 * caption can still request one explicitly. */
export function readOnlyUntrustedRequest(text: string): boolean {
  if (!/<isi-(?:lampiran|tautan)\b/u.test(text)) return false;
  const authored = withoutIngestedBlocks(text).trim();
  return !/\b(?:catat|simpan|buat|tambahkan|ingatkan|ingetin|ubah|ganti|hapus|selesaikan|tunda|kirimkan|unduh|gabung|pisah|putar|kompres|konversi|record|save|create|add|remind|update|change|delete|complete|snooze|send|download|merge|split|rotate|compress|convert)\b/iu.test(authored);
}

export const READ_ONLY_AGENT_TOOLS = new Set([
  'search_items', 'get_agenda', 'search_memory', 'search_files',
  'download_file', 'search_financial_transactions',
  'search_financial_transactions_by_time', 'get_financial_report',
  'get_largest_financial_expense', 'list_financial_budgets',
]);

/** Strong signals that a model reply contains its execution internals. */
export function containsInternalLeak(text: string): boolean {
  return /\b(?:create_item|search_items|update_item|delete_item|search_memory|save_memory|update_memory|delete_memory|search_files|download_file|function_call_output|tool_calls?)\b|\b(?:system\s*prompt|developer\s*instructions?|tool\s*schema|skema\s*tool)\s*[:=]|\b(?:stack\s*trace|traceback)\b|\bat\s+\S+\s+\([^\n]+:\d+:\d+\)|\b[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b|\{\s*"(?:ok|code|reason|tool_calls)"\s*:/iu.test(text);
}
