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
    'Ancang-ancangnya harus antara 1 menit dan 7 hari sebelum waktunya.',
  recurrenceExhausted: 'Pengulangannya sudah nggak punya jadwal berikutnya.',
  noteTitleRequired: 'Catatan perlu judul.',
  freeCaptureLimit:
    'Kuota 20 capture bulan ini sudah habis. Upgrade ke Pro untuk menambah item baru.',
  freeReminderLimit: (limit: number): string =>
    `Paket gratis cuma bisa ${limit} pengingat aktif. Selesaikan satu dulu, atau mulai trial 7 hari.`,

  // Channels — F01, F12
  whatsappNeedsPro: 'WhatsApp cuma ada di paket Pro dan selama trial.',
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
