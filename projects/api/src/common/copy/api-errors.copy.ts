/**
 * Every error message a person can end up reading, in one place.
 *
 * Indonesian, because these are product text and not logs: the dashboard shows
 * them verbatim, and the agent hands them to the model, which passes them on
 * to someone chatting in Indonesian. Code, comments and log lines stay in
 * English.
 *
 * The one deliberate exception is the catch-all 404 for unknown routes, which
 * addresses an API client rather than a user.
 */
import { isEnglishLocale } from '../types/locale.type.js';

export const API_ERRORS = {
  notFound: (resource: string): string => `${resource} tidak ditemukan.`,

  // Items — F03, F04, F11
  snoozeIntoThePast: 'Waktu tundanya harus di masa depan.',
  bulkPriorityMissing: 'Aksi ubah prioritas butuh nilai prioritasnya.',
  invalidRecurrence: 'Aturan pengulangannya nggak kebaca.',
  reminderTimeAlreadyPassed: 'Pilih waktu pengingat yang belum lewat.',
  invalidDate: 'Format waktunya nggak kebaca.',
  eventStartRequired: 'Acara perlu waktu mulai.',
  eventEndRequired: 'Acara perlu waktu selesai.',
  eventEndBeforeStart: 'Waktu selesai harus setelah waktu mulai.',
  invalidTaskBoard: 'Susunan papan tugasnya tidak valid.',
  contactDetailsOnly: 'Email, telepon, dan perusahaan hanya untuk kontak.',
  invalidLeadMinutes:
    'Remindernya harus antara 1 menit dan 7 hari sebelum waktunya.',
  recurrenceExhausted: 'Pengulangannya sudah nggak punya jadwal berikutnya.',
  noteTitleRequired: 'Catatan perlu judul.',
  systemFolderLocked:
    'Folder Suara, Foto, Dokumen, dan Tautan nggak bisa diubah — satsy nyimpen file baru ke situ.',
  folderNameTaken: (name: string): string =>
    `Sudah ada folder bernama ${name} di sini. Pakai nama lain ya.`,
  folderIntoItself: 'Folder nggak bisa dipindah ke dalam dirinya sendiri.',
  folderTooDeep: (depth: number): string =>
    `Folder cuma bisa bersarang sampai ${depth} tingkat.`,
  fileNameRequired: 'File perlu nama.',
  uploadEmpty: 'Filenya kosong.',
  uploadTooLarge: (limit: string): string =>
    `File ini lebih dari ${limit}. Kecilkan dulu atau pecah jadi beberapa file.`,
  storageFull:
    'Penyimpananmu penuh. Hapus file yang nggak kepakai dulu, atau upgrade paket.',
  linkHasNoFile: 'Tautan nggak punya file buat dibagikan.',
  shareLinkInvalid: 'Tautan berbaginya sudah nggak berlaku.',
  dailyQuota: (kind: 'reminder' | 'task', limit: number): string =>
    kind === 'reminder'
      ? `Jatah ${limit} pengingat hari ini sudah kepakai. Besok pagi penuh lagi, atau upgrade biar nggak dibatasi.`
      : `Jatah ${limit} tugas hari ini sudah kepakai. Besok pagi penuh lagi, atau upgrade biar nggak dibatasi.`,
  eventQuota: (limit: number): string =>
    `Jatah ${limit} acara bulan ini sudah kepakai. Tanggal 1 penuh lagi, atau upgrade biar nggak dibatasi.`,
  contactLimit: (limit: number): string =>
    `Paketmu nyimpen ${limit} kontak. Hapus salah satu dulu, atau upgrade buat kontak tanpa batas.`,
  noteLimit: (limit: number): string =>
    `Paketmu nyimpen ${limit} catatan, dan semuanya permanen. Ganti salah satu, atau upgrade buat nambah.`,

  // Channels — F01, F12
  whatsappNeedsPro: 'WhatsApp cuma ada di paket Pro, Max, dan masa trial.',
  mediaNeedsPro:
    'Paket gratis belum bisa nerima file. Upgrade ke Pro buat kirim foto dan dokumen.',
  voiceNeedsPro:
    'Voice note cuma ada di paket Pro dan Max. Ketik aja, aku tetap catat.',
  calendarSyncNeedsPro: 'Sinkron Google Calendar ada di paket Pro dan Max.',
  groupsNeedMax:
    'Aku baru bisa masuk grup di paket Max. Di chat pribadi tetap jalan seperti biasa.',
  telegramNotConfigured: 'Penautan Telegram belum disiapkan di server ini.',
  noWhatsappNumber:
    'Belum ada nomor WhatsApp yang siap. Coba lagi sebentar lagi.',
  linkRequestIncomplete:
    'Kode tautan dan identitas kanal dua-duanya wajib ada.',
  linkCodeSpent: 'Kode tautannya sudah nggak berlaku. Minta yang baru ya.',
  channelTakenByAnotherAccount: (channel: string): string =>
    `Akun ${channel} ini sudah tertaut ke akun satsy yang lain.`,

  // Onboarding — F01, F11
  trialAlreadyUsed: 'Trial 7 hari sudah pernah dipakai di akun ini.',
  planNotPaid: 'Paketnya belum aktif. Selesaikan pembayarannya dulu.',
  pickAtLeastOneChannel:
    'Pilih minimal satu kanal — satsy hidupnya di dalam chat.',
  invalidTimezone: 'Zona waktunya tidak dikenali.',
  primaryChannelNotLinked: 'Kanal utama harus sudah tertaut dan aktif.',
  accountDeleteConfirmation:
    'Ketik HAPUS AKUN untuk mengonfirmasi penghapusan akun.',

  // Auth — F01, F10
  signInRequired: 'Masuk dulu ya.',
  sessionInvalid: 'Sesinya sudah nggak berlaku. Masuk lagi ya.',
  signInAttemptExpired: 'Percobaan masuknya kedaluwarsa. Ulangi dari awal ya.',
  googleSignInFailed: 'Masuk lewat Google gagal.',
  googleEmailUnverified: 'Alamat email Google kamu belum terverifikasi.',
  googleNotConfigured: 'Masuk lewat Google belum disiapkan di server ini.',

  // Agent
  agentNotConfigured: 'Asistennya belum disiapkan di server ini.',
} as const;

export type ApiErrors = {
  [Key in keyof typeof API_ERRORS]: (typeof API_ERRORS)[Key] extends (
    ...args: infer Args
  ) => string
    ? (...args: Args) => string
    : string;
};

export const API_ERRORS_EN: ApiErrors = {
  notFound: (resource: string): string => `${resource} was not found.`,
  snoozeIntoThePast: 'The snooze time must be in the future.',
  bulkPriorityMissing: 'Changing priority requires a priority value.',
  invalidRecurrence: "I couldn't understand that recurrence rule.",
  reminderTimeAlreadyPassed: 'Choose a reminder time in the future.',
  invalidDate: "I couldn't understand that time.",
  eventStartRequired: 'An event needs a start time.',
  eventEndRequired: 'An event needs an end time.',
  eventEndBeforeStart: 'The end time must be after the start time.',
  invalidTaskBoard: 'The task-board arrangement is invalid.',
  contactDetailsOnly: 'Email, phone, and company fields are only for contacts.',
  invalidLeadMinutes: 'An advance warning must be between 1 minute and 7 days.',
  recurrenceExhausted: 'That recurrence has no future occurrences.',
  noteTitleRequired: 'A note needs a title.',
  systemFolderLocked:
    'The Audio, Photos, Documents, and Links folders cannot be changed — satsy files new arrivals there.',
  folderNameTaken: (name: string): string =>
    `A folder named ${name} already exists here. Pick another name.`,
  folderIntoItself: 'A folder cannot be moved inside itself.',
  folderTooDeep: (depth: number): string =>
    `Folders can only nest ${depth} levels deep.`,
  fileNameRequired: 'A file needs a name.',
  uploadEmpty: 'That file is empty.',
  uploadTooLarge: (limit: string): string =>
    `This file is larger than ${limit}. Shrink it or split it up first.`,
  storageFull:
    'Your storage is full. Delete files you no longer need, or upgrade your plan.',
  linkHasNoFile: 'A link has no file to share.',
  shareLinkInvalid: 'That share link is no longer valid.',
  dailyQuota: (kind: 'reminder' | 'task', limit: number): string =>
    kind === 'reminder'
      ? `You have used today's ${limit} reminders. They refill tomorrow morning, or upgrade to remove the cap.`
      : `You have used today's ${limit} tasks. They refill tomorrow morning, or upgrade to remove the cap.`,
  eventQuota: (limit: number): string =>
    `You have used this month's ${limit} events. They refill on the 1st, or upgrade to remove the cap.`,
  contactLimit: (limit: number): string =>
    `Your plan holds ${limit} contacts. Delete one first, or upgrade for unlimited contacts.`,
  noteLimit: (limit: number): string =>
    `Your plan holds ${limit} notes, and they are permanent. Replace one, or upgrade for more.`,
  whatsappNeedsPro: 'WhatsApp is available on Pro, Max, and during the trial.',
  mediaNeedsPro:
    'The free plan cannot take files.  Upgrade to Pro to send photos and documents.',
  voiceNeedsPro:
    'Voice notes are on Pro and Max. Type it instead — I will still write it down.',
  calendarSyncNeedsPro: 'Google Calendar sync is on Pro and Max.',
  groupsNeedMax:
    'I can only join groups on Max. Private chat keeps working as usual.',
  telegramNotConfigured: 'Telegram linking is not configured on this server.',
  noWhatsappNumber:
    'No WhatsApp number is available right now. Try again shortly.',
  linkRequestIncomplete: 'A link code and channel identity are both required.',
  linkCodeSpent: 'That link code is no longer valid. Request a new one.',
  channelTakenByAnotherAccount: (channel: string): string =>
    `This ${channel} account is already linked to another satsy account.`,
  trialAlreadyUsed: 'This account has already used its 7-day trial.',
  planNotPaid: 'The plan is not active yet. Finish the payment first.',
  pickAtLeastOneChannel:
    'Choose at least one channel — satsy lives inside chat.',
  invalidTimezone: 'That timezone is not recognized.',
  primaryChannelNotLinked:
    'The primary channel must already be linked and active.',
  accountDeleteConfirmation: 'Type DELETE ACCOUNT to confirm account deletion.',
  signInRequired: 'Sign in first.',
  sessionInvalid: 'Your session is no longer valid. Sign in again.',
  signInAttemptExpired: 'That sign-in attempt expired. Start again.',
  googleSignInFailed: 'Google sign-in failed.',
  googleEmailUnverified: 'Your Google email address is not verified.',
  googleNotConfigured: 'Google sign-in is not configured on this server.',
  agentNotConfigured: 'The assistant is not configured on this server.',
} as const;

export function apiErrors(locale: string | undefined): ApiErrors {
  return isEnglishLocale(locale) ? API_ERRORS_EN : API_ERRORS;
}

const STATIC_ENGLISH_MESSAGES = new Map<string, string>(
  Object.keys(API_ERRORS)
    .filter(
      (key) => typeof API_ERRORS[key as keyof typeof API_ERRORS] === 'string',
    )
    .map((key) => [
      API_ERRORS[key as keyof typeof API_ERRORS] as string,
      API_ERRORS_EN[key as keyof typeof API_ERRORS_EN] as string,
    ]),
);

const EXTRA_STATIC_ENGLISH_MESSAGES = new Map<string, string>([
  ['Pembayaran belum dikonfigurasi.', 'Payments are not configured.'],
  [
    'Gateway pembayaran belum bisa dihubungi. Coba cek status lagi.',
    'The payment gateway could not be reached. Check the status again shortly.',
  ],
  ['Pembayaran tidak ditemukan.', 'Payment was not found.'],
  ['Signature pembayaran tidak valid.', 'The payment signature is invalid.'],
  ['Detail pembayaran tidak cocok.', 'The payment details do not match.'],
]);

/** Localizes a completed API error without changing exception semantics. */
export function translateApiMessage(
  message: string,
  locale: string | undefined,
): string {
  if (!isEnglishLocale(locale)) return message;

  const exact = STATIC_ENGLISH_MESSAGES.get(message);
  if (exact) return exact;

  const extraExact = EXTRA_STATIC_ENGLISH_MESSAGES.get(message);
  if (extraExact) return extraExact;

  const missing = /^(.+) tidak ditemukan\.$/.exec(message);
  if (missing) return API_ERRORS_EN.notFound(englishResource(missing[1]));

  const daily = /^Jatah (\d+) (pengingat|tugas) hari ini sudah kepakai\./.exec(
    message,
  );
  if (daily)
    return API_ERRORS_EN.dailyQuota(
      daily[2] === 'pengingat' ? 'reminder' : 'task',
      Number(daily[1]),
    );

  const events = /^Jatah (\d+) acara bulan ini sudah kepakai\./.exec(message);
  if (events) return API_ERRORS_EN.eventQuota(Number(events[1]));

  const contacts = /^Paketmu nyimpen (\d+) kontak\./.exec(message);
  if (contacts) return API_ERRORS_EN.contactLimit(Number(contacts[1]));

  const notes = /^Paketmu nyimpen (\d+) catatan,/.exec(message);
  if (notes) return API_ERRORS_EN.noteLimit(Number(notes[1]));

  const folderTaken = /^Sudah ada folder bernama (.+) di sini\./.exec(message);
  if (folderTaken) return API_ERRORS_EN.folderNameTaken(folderTaken[1]);

  const deep = /^Folder cuma bisa bersarang sampai (\d+) tingkat\.$/.exec(message);
  if (deep) return API_ERRORS_EN.folderTooDeep(Number(deep[1]));

  const tooLarge = /^File ini lebih dari (.+)\. Kecilkan/.exec(message);
  if (tooLarge) return API_ERRORS_EN.uploadTooLarge(tooLarge[1]);

  const linked = /^Akun (.+) ini sudah tertaut ke akun satsy yang lain\.$/.exec(
    message,
  );
  if (linked) return API_ERRORS_EN.channelTakenByAnotherAccount(linked[1]);

  return message;
}

function englishResource(resource: string): string {
  return (
    {
      Berkas: 'File',
      Folder: 'Folder',
      Catatan: 'Note',
      Item: 'Item',
      Kanal: 'Channel',
      Lampiran: 'Attachment',
      Memori: 'Memory',
      Pesan: 'Message',
    }[resource] ?? resource
  );
}
