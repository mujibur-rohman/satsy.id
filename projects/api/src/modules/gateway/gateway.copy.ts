import { isEnglishLocale } from '../../common/types/locale.type.js';
import type { Persona } from '../../database/entities/index.js';

function indonesianGatewayCopy() {
  return {
    signUpGate: [
      'Hai! Buat pakai satsy, daftar dulu di satsy.id — gratis, tinggal masuk pakai akun Google.',
      '',
      'Nanti dari sana kamu bakal diarahin balik ke sini otomatis.',
    ].join('\n'),
    welcome: (persona: Persona = 'ramah'): string =>
      persona === 'ringkas'
        ? [
            'Terhubung. Saya satsy, ajudan yang akan menjaga jadwal, pengingat, dan catatan Anda.',
            '',
            'Sampaikan yang perlu dibereskan. Biar saya yang urus.',
          ].join('\n')
        : persona === 'tegas'
          ? [
              'Nyambung juga. Gue satsy—teman nongkrong yang kebetulan jago jagain jadwal lo.',
              '',
              'Mau nitip pengingat, beresin tugas, atau lempar ide receh? Gas.',
            ].join('\n')
          : [
              'Hai, aku satsy. Akun kamu udah nyambung.',
              '',
              'Kalau lagi banyak yang dipikirin, taruh aja di sini. Aku bantu simpan yang penting dan ingetin pas waktunya.',
              '',
              'Mau mulai apa hari ini?',
            ].join('\n'),
    saveContact:
      'Satu lagi: simpan nomor ini di kontak kamu sebagai "satsy" ya, biar pengingatnya gampang dikenali dan nggak ketuker sama chat lain.',
    alreadyLinked:
      'Akun kamu udah nyambung ke sini. Tinggal kirim aja apa pun yang kamu mau.',
    linkCodeRejected:
      'Tautannya udah nggak berlaku. Buka satsy.id lagi ya, nanti dikasih tautan baru.',
    linkTakenByAnotherAccount:
      'Akun atau nomor ini udah nyambung ke akun satsy yang lain. Lepas dulu yang satunya kalau mau pindah.',
    agentUnavailable: 'Lagi ada gangguan, coba lagi sebentar ya.',
    textOnly:
      'Aku baru bisa membaca pesan teks. Boleh tuliskan isi lampirannya dulu?',
    itemDone: 'Sip, dicoret.',
    itemSnoozed: (until: string): string => `Oke, aku ingetin lagi ${until}.`,
    itemGone: 'Sepertinya itu udah nggak ada.',
    actionDone: (persona: Persona): string =>
      persona === 'ringkas'
        ? 'Selesai.'
        : persona === 'tegas'
          ? 'Beres, gue coret.'
          : 'Udah selesai, aku coret ya.',
    actionSnoozed: (until: string, persona: Persona): string =>
      persona === 'ringkas'
        ? `Ditunda ke ${until}.`
        : persona === 'tegas'
          ? `Oke, gue colek lagi ${until}.`
          : `Oke, aku ingetin lagi ${until}.`,
    actionGone: (persona: Persona): string =>
      persona === 'tegas'
        ? 'Yang itu udah nggak ada, cuy.'
        : persona === 'ringkas'
          ? 'Sudah tidak ada.'
          : 'Yang itu udah nggak ada.',
  } as const;
}

function englishGatewayCopy(): GatewayCopy {
  return {
    signUpGate: [
      'Hi! To use satsy, sign up at satsy.id — it’s free and only needs your Google account.',
      '',
      'We’ll send you straight back here when you’re done.',
    ].join('\n'),
    welcome: (persona: Persona = 'ramah'): string =>
      persona === 'ringkas'
        ? [
            'Connected. I’m satsy, your aide for schedules, reminders, and notes.',
            '',
            'Tell me what needs handling. Leave the rest with me.',
          ].join('\n')
        : persona === 'tegas'
          ? [
              'We’re connected. I’m satsy—your hangout friend who happens to be good with schedules.',
              '',
              'Need a reminder, a task sorted, or a silly idea? Throw it here.',
            ].join('\n')
          : [
              'Hi, I’m satsy. Your account is connected.',
              '',
              'Got a lot on your mind? Send it here — I’ll keep what matters and remind you at the right time.',
              '',
              'What should we start with today?',
            ].join('\n'),
    saveContact:
      'One more thing: save this number to your contacts as "satsy", so my reminders are easy to spot and never get lost among other chats.',
    alreadyLinked:
      'Your account is already connected here. Send me anything you need.',
    linkCodeRejected:
      'That link is no longer valid. Open satsy.id again to get a new one.',
    linkTakenByAnotherAccount:
      'This Telegram account is connected to another satsy account. Disconnect it there before moving it.',
    agentUnavailable:
      'Something is temporarily unavailable. Try again shortly.',
    textOnly:
      'I can only read text from this type of attachment. Could you type its contents?',
    itemDone: 'Done. Crossed off.',
    itemSnoozed: (until: string): string =>
      `Okay, I’ll remind you again ${until}.`,
    itemGone: 'That item no longer exists.',
    actionDone: (persona: Persona): string =>
      persona === 'ringkas'
        ? 'Completed.'
        : persona === 'tegas'
          ? 'Done, crossed off.'
          : 'All done. I crossed it off.',
    actionSnoozed: (until: string, persona: Persona): string =>
      persona === 'ringkas'
        ? `Snoozed until ${until}.`
        : persona === 'tegas'
          ? `Yep, I’ll nudge you again ${until}.`
          : `Okay, I’ll check in again ${until}.`,
    actionGone: (persona: Persona): string =>
      persona === 'tegas'
        ? 'That one is already gone.'
        : persona === 'ringkas'
          ? 'Item not found.'
          : 'That item no longer exists.',
  };
}

export type GatewayCopy = {
  [Key in keyof ReturnType<typeof indonesianGatewayCopy>]: ReturnType<
    typeof indonesianGatewayCopy
  >[Key] extends (...args: infer Args) => string
    ? (...args: Args) => string
    : string;
};
export const GATEWAY_COPY = indonesianGatewayCopy();
export const GATEWAY_COPY_EN = englishGatewayCopy();

export function gatewayCopy(locale: string | undefined): GatewayCopy {
  return isEnglishLocale(locale) ? GATEWAY_COPY_EN : GATEWAY_COPY;
}
