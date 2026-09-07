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

  /**
   * F01 §4.6. The first thing a newly linked account sees — and the message
   * that establishes who is talking to whom, so it is written in persona
   * (F09-usulan §4.8). The persona is already known here: the onboarding
   * survey runs before channel linking (`OnboardingService.saveSurvey` →
   * `chooseChannels`).
   */
  welcome: (persona: Persona = 'ramah'): string =>
    persona === 'ringkas'
      ? [
          'Terhubung. Saya satsy, yang pegang jadwal, pengingat, dan catatan Anda.',
          '',
          'Kirim apa saja, saya yang rapikan. Mulai dari mana?',
        ].join('\n')
      : persona === 'tegas'
        ? [
            'Nyambung. Aku satsy — tugasku bikin nggak ada yang kelewat.',
            '',
            'Lempar satu hal yang paling kamu tunda minggu ini. Kita mulai dari situ.',
          ].join('\n')
        : [
            'Hai, aku satsy. Akun kamu udah nyambung 😊',
            '',
            'Lagi banyak yang dipikirin? Ceritain aja di sini — aku bantu simpan yang penting dan ngingetin pas waktunya.',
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

  /**
   * Answers to the buttons on a reminder. Handled without the model.
   *
   * These are read three times a day, which is the whole design constraint:
   * anything that scolds turns into nagging by the third read. Mandor says
   * "Terakhir ya" once on a snooze and then drops it — the old copy repeated
   * "Jangan lewatkan lagi" on every single one (F09-usulan §4.7).
   */
  itemDone: 'Sip, dicoret.',
  itemSnoozed: (until: string): string => `Oke, aku ingetin lagi ${until}.`,
  itemGone: 'Item itu udah nggak ada.',
  actionDone: (persona: Persona): string =>
    persona === 'ringkas'
      ? 'Selesai.'
      : persona === 'tegas'
        ? 'Kelar. Berikutnya.'
        : 'Sip, dicoret.',
  actionSnoozed: (until: string, persona: Persona): string =>
    persona === 'ringkas'
      ? `Ditunda ke ${until}.`
      : persona === 'tegas'
        ? `Ditunda ke ${until}. Terakhir ya.`
        : `Oke, aku colek lagi ${until}.`,
  actionGone: (persona: Persona): string =>
    persona === 'tegas'
      ? 'Item itu sudah tidak ada. Pilih yang lain.'
      : persona === 'ringkas'
        ? 'Item tidak ada.'
        : 'Item itu udah nggak ada.',
} as const;
