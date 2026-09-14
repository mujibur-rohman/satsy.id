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
            'Berhasil terhubung. Saya satsy, yang bakal bantu atur jadwal, pengingat, dan catatan Anda.',
            '',
            'Kirim apa saja, saya yang rapikan. Mulai dari mana?',
          ].join('\n')
        : persona === 'tegas'
          ? [
              'Sudah Terhubung. Aku satsy — tugasku bikin biar kamu nggak ada yang kelewat.',
              '',
              'Lempar satu hal yang paling sering kamu tunda minggu ini. Kita mulai dari situ.',
            ].join('\n')
          : [
              'Hai, aku satsy. Akun kamu udah nyambung nih 😊',
              '',
              'Lagi banyak yang dipikirin? Ceritain aja di sini — aku bantu kamu buat simpan sesuatu yang penting dan ngingetin pas waktunya.',
              '',
              'Mau mulai apa hari ini?',
            ].join('\n'),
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
          ? 'Sudah selesai.'
          : 'Sip, dah selesai nih, aku coret ya.',
    actionSnoozed: (until: string, persona: Persona): string =>
      persona === 'ringkas'
        ? `Ditunda ke ${until}.`
        : persona === 'tegas'
          ? `Ditunda ke ${until}. Kalo bisa ini terakhir ya.`
          : `Oke, aku ingetin lagi nanti di ${until}.`,
    actionGone: (persona: Persona): string =>
      persona === 'tegas'
        ? 'Itu sudah tidak ada. Pilih yang lain.'
        : persona === 'ringkas'
          ? 'Sudah tidak ada.'
          : 'Itu udah nggak ada cuy.',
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
            'Connected. I’m satsy, responsible for your schedule, reminders, and notes.',
            '',
            'Send me anything and I’ll organize it. Where should we start?',
          ].join('\n')
        : persona === 'tegas'
          ? [
              'Connected. I’m satsy — my job is to keep things from slipping.',
              '',
              'Send me the one thing you’ve postponed the longest this week. Start now.',
            ].join('\n')
          : [
              'Hi, I’m satsy. Your account is connected 😊',
              '',
              'Got a lot on your mind? Send it here — I’ll keep what matters and remind you at the right time.',
              '',
              'What should we start with today?',
            ].join('\n'),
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
          ? 'Done. Next task.'
          : 'Done. Crossed off.',
    actionSnoozed: (until: string, persona: Persona): string =>
      persona === 'ringkas'
        ? `Snoozed until ${until}.`
        : persona === 'tegas'
          ? `Snoozed until ${until}. Don’t move it again.`
          : `Okay, I’ll check in again ${until}.`,
    actionGone: (persona: Persona): string =>
      persona === 'tegas'
        ? 'That item no longer exists. Pick another one.'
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
