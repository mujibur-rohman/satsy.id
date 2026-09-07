import type { Persona } from '../../database/entities/index.js';

/**
 * Everything the gateway says to a user, in one file.
 *
 * Indonesian, because this is what a person reads; the code around it stays in
 * English. Wording follows F01 §4.6 and §4.7 closely — the gate copy in
 * particular has to invite a stranger to sign up without implying they already
 * have an account.
 */
export const GATEWAY_COPY = {
  /** F01 §4.7. Sent to a Telegram account that satsy does not know. */
  signUpGate: [
    'Hai! Buat pakai satsy, daftar dulu di satsy.id — gratis, tinggal masuk pakai akun Google.',
    '',
    'Nanti dari sana kamu bakal diarahin balik ke sini otomatis.',
  ].join('\n'),

  /** F01 §4.6. The first thing a newly linked account sees. */
  welcome: (): string =>
    [
      'Hai, aku satsy. Akun kamu sudah terhubung 😊',
      '',
      'Lagi banyak yang dipikirin? Ceritain aja di sini. Aku bantu simpan hal penting, catat rencana kamu, dan ngingetin sesuatu yang kamu perlu.',
      '',
      'Mau mulai dari apa hari ini?',
    ].join('\n'),

  alreadyLinked:
    'Akun kamu udah nyambung ke sini. Tinggal kirim aja apa pun yang kamu mau.',

  /** F01 §5: an expired or spent code sends the user back to the web to get a new one. */
  linkCodeRejected:
    'Tautannya udah nggak berlaku. Buka satsy.id lagi ya, nanti dikasih tautan baru.',

  /** F01 §5: refuse, and say so — never move the identity quietly. */
  linkTakenByAnotherAccount:
    'Akun Telegram ini udah nyambung ke akun satsy yang lain. Lepas dulu dari sana kalau mau pindah.',

  /** Doc 02 §8: satsy is never silent, so a failure gets an answer too. */
  agentUnavailable: 'Lagi ada gangguan, coba lagi sebentar ya.',
  textOnly:
    'Aku baru bisa membaca pesan teks. Boleh tuliskan isi lampirannya dulu?',

  /** Answers to the buttons on a reminder. Handled without the model. */
  itemDone: 'Sip, dicoret.',
  itemSnoozed: (until: string): string => `Oke, aku ingetin lagi ${until}.`,
  itemGone: 'Item itu udah nggak ada.',
  actionDone: (persona: Persona): string =>
    persona === 'ringkas'
      ? 'Selesai.'
      : persona === 'tegas'
        ? 'Selesai. Lanjut ke berikutnya.'
        : 'Sip, dicoret.',
  actionSnoozed: (until: string, persona: Persona): string =>
    persona === 'ringkas'
      ? `Ditunda sampai ${until}.`
      : persona === 'tegas'
        ? `Ditunda sampai ${until}. Jangan lewatkan lagi.`
        : `Oke, aku ingetin lagi ${until}.`,
  actionGone: (persona: Persona): string =>
    persona === 'tegas'
      ? 'Item itu sudah tidak ada. Pilih item lain.'
      : persona === 'ringkas'
        ? 'Item tidak ada.'
        : 'Item itu udah nggak ada.',
} as const;
