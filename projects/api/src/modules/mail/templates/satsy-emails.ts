import type { PlanTier } from '../../users/plan.js';
import { renderEmail, type RenderedEmail } from './layout.js';

type PaidTier = Exclude<PlanTier, 'free'>;
type BillingPeriod = 'monthly' | 'yearly';

const TIER_NAME: Record<PaidTier, string> = { pro: 'Pro', max: 'Max' };
const PERIOD_NAME: Record<BillingPeriod, string> = {
  monthly: 'bulanan',
  yearly: 'tahunan',
};

/** F11 §4: what stops on Free. Structured data is never part of it. */
const FREE_PLAN_STOPS =
  'Satsy hanya bisa dipakai lewat Telegram. Voice note, file, dan sinkronisasi Google Calendar berhenti.';
const FREE_PLAN_CHANGES = `${FREE_PLAN_STOPS} Pengingat, tugas, dan catatanmu tetap ada.`;

interface Recipient {
  name: string;
  /** IANA zone from the user's profile; dates are shown as they live them. */
  timeZone?: string;
}

export function welcomeEmail(input: Recipient & { dashboardUrl: string }): RenderedEmail {
  return renderEmail({
    subject: 'Selamat datang di Satsy',
    preheader: 'Satu chat untuk pengingat, tugas, jadwal, dan catatanmu.',
    mascot: { name: 'chat', alt: 'Satsy si tupai sedang membalas chat di ponselnya' },
    heading: `Halo, ${firstName(input.name)}. Satsy siap bantu`,
    paragraphs: [
      'Mulai sekarang, pengingat, tugas, jadwal, dan catatan bisa kamu titipkan lewat chat. Tulis seperti ngobrol biasa, Satsy yang merapikannya.',
      'Contohnya: “ingatkan bayar listrik tanggal 20 jam 9 pagi” atau “catat nomor WA Pak Budi 0812 3456 7890”.',
    ],
    action: { label: 'Sambungkan WhatsApp atau Telegram', url: input.dashboardUrl },
    reason: 'Kamu menerima email ini karena baru membuat akun Satsy dengan alamat ini.',
  });
}

export function paymentReceivedEmail(
  input: Recipient & {
    tier: PaidTier;
    period: BillingPeriod;
    amountIdr: number;
    method: string;
    reference: string;
    paidAt: Date;
    activeUntil: Date;
    billingUrl: string;
  },
): RenderedEmail {
  const tier = TIER_NAME[input.tier];
  const until = formatDate(input.activeUntil, input.timeZone);
  return renderEmail({
    subject: `Pembayaran diterima, Satsy ${tier} aktif sampai ${until}`,
    preheader: `${formatRupiah(input.amountIdr)} untuk Satsy ${tier} ${PERIOD_NAME[input.period]}.`,
    mascot: { name: 'happy', alt: 'Satsy si tupai melompat senang di tengah konfeti' },
    heading: `Satsy ${tier} sudah aktif`,
    paragraphs: [
      `Terima kasih, ${firstName(input.name)}. Pembayaranmu sudah kami terima, dan semua fitur ${tier} bisa langsung kamu pakai.`,
    ],
    details: [
      { label: 'Paket', value: `${tier} ${PERIOD_NAME[input.period]}` },
      { label: 'Total', value: formatRupiah(input.amountIdr) },
      { label: 'Metode', value: input.method },
      { label: 'Dibayar', value: formatDate(input.paidAt, input.timeZone) },
      { label: 'Aktif sampai', value: until },
      { label: 'No. referensi', value: input.reference },
    ],
    action: { label: 'Lihat langganan', url: input.billingUrl },
    closing: ['Simpan email ini sebagai bukti pembayaran.'],
    reason: 'Kamu menerima email ini karena ada pembayaran langganan Satsy dari akunmu.',
  });
}

/**
 * A virtual account number or minimarket code stays payable for a day, and
 * the checkout page is usually closed long before the transfer happens.
 */
export function paymentPendingEmail(
  input: Recipient & {
    tier: PaidTier;
    period: BillingPeriod;
    upgrade: boolean;
    amountIdr: number;
    method: string;
    payCode: string;
    expiresAt: Date;
    checkoutUrl: string;
  },
): RenderedEmail {
  const tier = TIER_NAME[input.tier];
  const deadline = formatDateTime(input.expiresAt, input.timeZone);
  const plan = input.upgrade
    ? `Upgrade ke ${tier}`
    : `${tier} ${PERIOD_NAME[input.period]}`;
  return renderEmail({
    subject: `Selesaikan pembayaran Satsy ${tier} sebelum ${deadline}`,
    preheader: `${formatRupiah(input.amountIdr)} lewat ${input.method}. Kode bayarnya ada di dalam.`,
    heading: 'Tagihanmu menunggu dibayar',
    paragraphs: [
      `${firstName(input.name)}, kode pembayaran untuk Satsy ${tier} sudah dibuat. Bayar dengan nominal persis seperti di bawah supaya paketnya langsung aktif.`,
    ],
    details: [
      { label: 'Paket', value: plan },
      { label: 'Total', value: formatRupiah(input.amountIdr) },
      { label: 'Metode', value: input.method },
      { label: 'Kode bayar', value: input.payCode },
      { label: 'Bayar sebelum', value: deadline },
    ],
    notice: {
      tone: 'warning',
      label: 'Lewat dari batas waktu,',
      text: 'kode ini tidak bisa dipakai lagi dan kamu perlu membuat tagihan baru.',
    },
    action: { label: 'Lihat cara bayar', url: input.checkoutUrl },
    closing: ['Sudah bayar? Abaikan email ini. Bukti pembayaran menyusul begitu dananya masuk.'],
    reason: 'Kamu menerima email ini karena membuat tagihan langganan Satsy dari akunmu.',
  });
}

export function planExpiringEmail(
  input: Recipient & {
    tier: PaidTier;
    expiresAt: Date;
    renewUrl: string;
    /** F11 §4: service keeps running this many days after `expiresAt`. */
    graceDays?: number;
    now?: Date;
  },
): RenderedEmail {
  const tier = TIER_NAME[input.tier];
  const date = formatDate(input.expiresAt, input.timeZone);
  const when = relativeDay(input.expiresAt, input.now ?? new Date(), input.timeZone);
  const afterwards = input.graceDays
    ? `Setelah itu ada masa tenggang ${input.graceDays} hari, lalu akunmu kembali ke paket Gratis.`
    : 'Setelah itu akunmu kembali ke paket Gratis.';
  return renderEmail({
    subject: `Satsy ${tier} kamu berakhir ${when}`,
    preheader: `Aktif sampai ${date}. Perpanjang supaya WhatsApp dan file-mu tetap jalan.`,
    mascot: { name: 'clock', alt: 'Satsy si tupai memegang jam weker' },
    heading: 'Langgananmu hampir habis',
    paragraphs: [`Satsy ${tier} kamu aktif sampai ${date}. ${afterwards}`],
    notice: {
      tone: 'warning',
      label: 'Yang berubah di paket Gratis:',
      text: `${FREE_PLAN_CHANGES} File lama dihapus permanen 7 hari kemudian.`,
    },
    action: { label: `Perpanjang Satsy ${tier}`, url: input.renewUrl },
    reason: `Kamu menerima email ini karena berlangganan Satsy ${tier}.`,
  });
}

export function trialEndingEmail(
  input: Recipient & { expiresAt: Date; subscribeUrl: string; now?: Date },
): RenderedEmail {
  const date = formatDate(input.expiresAt, input.timeZone);
  const when = relativeDay(input.expiresAt, input.now ?? new Date(), input.timeZone);
  return renderEmail({
    subject: `Trial Satsy Pro kamu selesai ${when}`,
    preheader: `Trial berakhir ${date}. Berlangganan supaya WhatsApp dan file-mu tetap jalan.`,
    mascot: { name: 'clock', alt: 'Satsy si tupai memegang jam weker' },
    heading: `Trial Pro selesai ${when}`,
    paragraphs: [
      `${firstName(input.name)}, trial Satsy Pro kamu berakhir ${date}. Tidak ada tagihan otomatis, jadi kalau kamu tidak berlangganan, akunmu kembali ke paket Gratis.`,
      'Berlangganan Pro sekarang tidak memotong sisa trial: periodenya baru dihitung setelah trial selesai. Semua pengingat, tugas, dan catatan yang sudah kamu buat tetap di tempatnya.',
    ],
    notice: {
      tone: 'warning',
      label: 'Yang berubah di paket Gratis:',
      text: FREE_PLAN_CHANGES,
    },
    action: { label: 'Pilih paket', url: input.subscribeUrl },
    reason: 'Kamu menerima email ini karena sedang memakai trial Satsy Pro.',
  });
}

export function planCanceledEmail(
  input: Recipient & { tier: PaidTier; endsAt: Date; resumeUrl: string },
): RenderedEmail {
  const tier = TIER_NAME[input.tier];
  const date = formatDate(input.endsAt, input.timeZone);
  return renderEmail({
    subject: `Langganan Satsy ${tier} dibatalkan, aktif sampai ${date}`,
    preheader: 'Semua fitur tetap jalan sampai akhir periode. Berubah pikiran? Lanjutkan kapan saja.',
    heading: 'Langgananmu sudah dibatalkan',
    paragraphs: [
      `${firstName(input.name)}, pembatalan Satsy ${tier} sudah kami catat. Semua fitur ${tier} tetap bisa kamu pakai sampai ${date}, lalu akunmu turun ke paket Gratis tanpa masa tenggang.`,
    ],
    details: [
      { label: 'Paket', value: `Satsy ${tier}` },
      { label: 'Aktif sampai', value: date },
      { label: 'Refund', value: 'Tidak ada' },
    ],
    notice: {
      tone: 'warning',
      label: 'Yang berubah di paket Gratis:',
      text: `${FREE_PLAN_CHANGES} File lama dihapus permanen 7 hari kemudian.`,
    },
    action: { label: 'Lanjutkan langganan', url: input.resumeUrl },
    closing: ['Bukan kamu yang membatalkan? Buka halaman langganan dan lanjutkan dari sana, lalu ganti sandi akun Google-mu.'],
    reason: `Kamu menerima email ini karena langganan Satsy ${tier} di akunmu dibatalkan.`,
  });
}

export function planEndedEmail(
  input: Recipient & {
    /** What ran out: a paid tier, or the trial. */
    previous: PaidTier | 'trial';
    /** When stored files go, or null when there were none. */
    filesPurgeAt: Date | null;
    subscribeUrl: string;
  },
): RenderedEmail {
  const trial = input.previous === 'trial';
  const name = trial ? 'Trial Satsy Pro' : `Satsy ${TIER_NAME[input.previous as PaidTier]}`;
  const purge = input.filesPurgeAt && formatDate(input.filesPurgeAt, input.timeZone);
  return renderEmail({
    subject: `${name} kamu sudah berakhir`,
    preheader: purge
      ? `Akunmu sekarang Gratis. File tersimpan dihapus ${purge}.`
      : 'Akunmu sekarang Gratis. Data yang sudah kamu buat tetap ada.',
    heading: 'Akunmu sekarang paket Gratis',
    paragraphs: [
      `${firstName(input.name)}, ${name} kamu sudah berakhir dan akunmu kembali ke paket Gratis. Pengingat, tugas, catatan, dan riwayat chat tetap tersimpan.`,
      `Yang berhenti: ${FREE_PLAN_STOPS}`,
    ],
    notice: purge
      ? {
          tone: 'danger',
          label: `File tersimpan dihapus permanen ${purge}.`,
          text: 'Unduh yang masih kamu perlukan sebelum tanggal itu, atau berlangganan lagi supaya file tetap disimpan.',
        }
      : undefined,
    action: { label: 'Berlangganan lagi', url: input.subscribeUrl },
    reason: trial
      ? 'Kamu menerima email ini karena trial Satsy Pro di akunmu berakhir.'
      : `Kamu menerima email ini karena langganan Satsy ${TIER_NAME[input.previous as PaidTier]} di akunmu berakhir.`,
  });
}

export function storagePurgeTomorrowEmail(
  input: Recipient & { purgeAt: Date; filesUrl: string },
): RenderedEmail {
  const date = formatDate(input.purgeAt, input.timeZone);
  return renderEmail({
    subject: 'File tersimpanmu di Satsy dihapus besok',
    preheader: `Dihapus permanen ${date}. Unduh sekarang, atau berlangganan lagi untuk menyimpannya.`,
    mascot: { name: 'document', alt: 'Satsy si tupai memeluk tumpukan dokumen' },
    heading: 'File-mu dihapus besok',
    paragraphs: [
      `${firstName(input.name)}, karena akunmu sekarang paket Gratis, file yang pernah kamu kirim ke Satsy akan dihapus permanen pada ${date}.`,
      'Pengingat, tugas, catatan, dan riwayat chat tidak ikut dihapus. Hanya file aslinya yang hilang.',
    ],
    notice: {
      tone: 'danger',
      label: 'Tidak bisa dibatalkan.',
      text: 'Setelah dihapus, file tidak bisa dipulihkan, termasuk oleh tim Satsy.',
    },
    action: { label: 'Unduh atau simpan file', url: input.filesUrl },
    closing: ['Berlangganan Pro atau Max sebelum tanggal itu membatalkan penghapusan.'],
    reason: 'Kamu menerima email ini karena ada file tersimpan di akun Satsy-mu yang akan dihapus.',
  });
}

export function whatsappDisconnectedEmail(
  input: Recipient & { settingsUrl: string },
): RenderedEmail {
  return renderEmail({
    subject: 'WhatsApp Satsy sedang tidak bisa dihubungi',
    preheader: 'Pakai Telegram dulu supaya pengingatmu tetap sampai.',
    mascot: { name: 'notFound', alt: 'Satsy si tupai menggaruk kepala dengan bingung' },
    heading: 'WhatsApp Satsy sedang terputus',
    paragraphs: [
      `${firstName(input.name)}, nomor WhatsApp yang kamu pakai untuk ngobrol dengan Satsy sedang tidak bisa dipakai. Kami sedang memulihkannya.`,
      'Satsy tidak akan menghubungimu duluan dari nomor WhatsApp lain. Kalau ada nomor yang mengaku Satsy dan meminta data atau pembayaran, abaikan.',
    ],
    notice: {
      tone: 'danger',
      label: 'Selama terputus,',
      text: 'pengingat dan balasan Satsy tidak bisa sampai lewat WhatsApp.',
    },
    action: { label: 'Pindah ke Telegram', url: input.settingsUrl },
    closing: ['Data dan pengingatmu aman. Begitu kamu pindah kanal, semuanya lanjut dari sana.'],
    reason: 'Kamu menerima email ini karena memakai Satsy lewat WhatsApp.',
  });
}

export function calendarDisconnectedEmail(
  input: Recipient & { reconnectUrl: string },
): RenderedEmail {
  return renderEmail({
    subject: 'Koneksi ke Google Calendar putus',
    preheader: 'Jadwal dari chat belum masuk ke kalendermu. Hubungkan ulang.',
    mascot: { name: 'notFound', alt: 'Satsy si tupai menggaruk kepala dengan bingung' },
    heading: 'Google Calendar tidak tersambung lagi',
    paragraphs: [
      `${firstName(input.name)}, Satsy tidak bisa lagi membaca atau menambah jadwal di Google Calendar kamu. Biasanya ini terjadi karena akses Satsy dicabut dari pengaturan akun Google.`,
    ],
    notice: {
      tone: 'danger',
      label: 'Selama belum tersambung,',
      text: 'jadwal yang kamu buat lewat chat tidak ikut masuk ke Google Calendar.',
    },
    action: { label: 'Hubungkan ulang Google Calendar', url: input.reconnectUrl },
    reason: 'Kamu menerima email ini karena menghubungkan Google Calendar ke akun Satsy.',
  });
}

/** UU PDP: a record that the right of access was honoured, and a tripwire if it was not them. */
export function dataExportedEmail(
  input: Recipient & { format: 'json' | 'csv'; exportedAt: Date; privacyUrl: string },
): RenderedEmail {
  const when = formatDateTime(input.exportedAt, input.timeZone);
  return renderEmail({
    subject: 'Salinan data Satsy-mu sudah diunduh',
    preheader: `Diunduh ${when}. Bukan kamu? Periksa akunmu.`,
    heading: 'Salinan datamu sudah diunduh',
    paragraphs: [
      `${firstName(input.name)}, salinan data akun Satsy-mu baru saja diunduh dari halaman Data & Privasi.`,
    ],
    details: [
      { label: 'Format', value: input.format === 'csv' ? 'CSV (item)' : 'JSON (seluruh data)' },
      { label: 'Waktu', value: when },
    ],
    action: { label: 'Buka Data & Privasi', url: input.privacyUrl },
    closing: ['Bukan kamu? Periksa keamanan akun Google-mu, karena akun Satsy masuk lewat akun Google itu.'],
    reason: 'Kamu menerima email ini karena ada ekspor data dari akun Satsy-mu.',
  });
}

export function accountDeletedEmail(
  input: Recipient & { deletedAt: Date; homeUrl: string },
): RenderedEmail {
  const when = formatDateTime(input.deletedAt, input.timeZone);
  return renderEmail({
    subject: 'Akun Satsy-mu sudah dihapus',
    preheader: 'Semua data akunmu sudah kami hapus.',
    heading: 'Akunmu sudah dihapus',
    paragraphs: [
      `${firstName(input.name)}, sesuai permintaanmu, akun Satsy beserta pengingat, tugas, catatan, file, riwayat chat, dan tautan kanalnya sudah kami hapus.`,
      'Terima kasih sudah memakai Satsy. Kalau suatu saat mau kembali, kamu bisa daftar lagi dengan akun Google yang sama sebagai akun baru.',
    ],
    details: [{ label: 'Dihapus', value: when }],
    action: { label: 'Kunjungi satsy.id', url: input.homeUrl },
    closing: ['Bukan kamu yang menghapus? Balas email ini secepatnya.'],
    reason: 'Kamu menerima email ini karena akun Satsy dengan alamat ini dihapus. Ini email terakhir dari kami.',
  });
}

function firstName(name: string): string {
  return name.trim().split(/\s+/)[0] || 'kamu';
}

export function formatRupiah(amount: number): string {
  return `Rp${new Intl.NumberFormat('id-ID').format(amount)}`;
}

function formatDate(date: Date, timeZone = 'Asia/Jakarta'): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

function formatDateTime(date: Date, timeZone = 'Asia/Jakarta'): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone,
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}

/** "hari ini", "besok" or "3 hari lagi", counted in calendar days where the reader lives. */
function relativeDay(target: Date, now: Date, timeZone = 'Asia/Jakarta'): string {
  const day = (date: Date) => {
    const [year, month, dayOfMonth] = new Intl.DateTimeFormat('en-CA', { timeZone })
      .format(date)
      .split('-')
      .map(Number);
    return Date.UTC(year!, month! - 1, dayOfMonth!) / 86_400_000;
  };
  const days = Math.max(0, day(target) - day(now));
  if (days === 0) return 'hari ini';
  if (days === 1) return 'besok';
  return `${days} hari lagi`;
}
