import type { PlanTier } from '../../users/plan.js';
import { renderEmail, type RenderedEmail } from './layout.js';

// Copy follows projects/app/CLAUDE.md, "Suara dan copy": "kamu", short active
// sentences, no exclamation marks, no "berhasil", "mohon" or "silakan".

type PaidTier = Exclude<PlanTier, 'free'>;
type BillingPeriod = 'monthly' | 'yearly';

const TIER_NAME: Record<PaidTier, string> = { pro: 'Pro', max: 'Max' };
const PERIOD_NAME: Record<BillingPeriod, string> = {
  monthly: 'bulanan',
  yearly: 'tahunan',
};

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

export function planExpiringEmail(
  input: Recipient & { tier: PaidTier; expiresAt: Date; renewUrl: string; now?: Date },
): RenderedEmail {
  const tier = TIER_NAME[input.tier];
  const date = formatDate(input.expiresAt, input.timeZone);
  const days = Math.max(
    1,
    Math.ceil((input.expiresAt.getTime() - (input.now ?? new Date()).getTime()) / 86_400_000),
  );
  const when = days === 1 ? 'besok' : `${days} hari lagi`;
  return renderEmail({
    subject: `Satsy ${tier} kamu berakhir ${when}`,
    preheader: `Aktif sampai ${date}. Perpanjang supaya WhatsApp dan file-mu tetap jalan.`,
    mascot: { name: 'clock', alt: 'Satsy si tupai memegang jam weker' },
    heading: 'Langgananmu hampir habis',
    paragraphs: [
      `Satsy ${tier} kamu aktif sampai ${date}. Setelah itu akunmu kembali ke paket Gratis.`,
    ],
    notice: {
      tone: 'warning',
      label: 'Yang berubah di paket Gratis:',
      text: 'Satsy hanya bisa dipakai lewat Telegram. Voice note, file, dan sinkronisasi Google Calendar berhenti. File lama dihapus permanen setelah masa tenggang.',
    },
    action: { label: `Perpanjang Satsy ${tier}`, url: input.renewUrl },
    reason: `Kamu menerima email ini karena berlangganan Satsy ${tier}.`,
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
