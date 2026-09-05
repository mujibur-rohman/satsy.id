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
  welcome: (name: string | null): string =>
    [
      name
        ? `Halo, ${name}. Akun kamu udah nyambung.`
        : 'Akun kamu udah nyambung.',
      '',
      'Cara pakainya cuma satu: kirim aja apa pun ke sini.',
      'Mau ngingetin sesuatu, nyimpen catatan, atau lempar foto struk —',
      'aku yang urus sisanya.',
      '',
      'Coba sekarang: ketik sesuatu yang kamu takut lupa minggu ini.',
    ].join('\n'),

  alreadyLinked: 'Akun kamu udah nyambung ke sini. Tinggal kirim aja apa pun.',

  /** F01 §5: an expired or spent code sends the user back to the web to get a new one. */
  linkCodeRejected:
    'Tautannya udah nggak berlaku. Buka satsy.id lagi ya, nanti dikasih tautan baru.',

  /** F01 §5: refuse, and say so — never move the identity quietly. */
  linkTakenByAnotherAccount:
    'Akun Telegram ini udah nyambung ke akun satsy yang lain. Lepas dulu dari sana kalau mau pindah.',

  /** Doc 02 §8: satsy is never silent, so a failure gets an answer too. */
  agentUnavailable: 'Lagi ada gangguan, coba lagi sebentar ya.',

  /** Answers to the buttons on a reminder. Handled without the model. */
  itemDone: 'Sip, dicoret.',
  itemSnoozed: (until: string): string => `Oke, aku ingetin lagi ${until}.`,
  itemGone: 'Item itu udah nggak ada.',
} as const;
