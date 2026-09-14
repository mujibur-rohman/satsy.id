import { describe, expect, it } from 'vitest';
import { renderEmail } from './layout.js';
import {
  accountDeletedEmail,
  calendarDisconnectedEmail,
  dataExportedEmail,
  paymentPendingEmail,
  paymentReceivedEmail,
  planCanceledEmail,
  planEndedEmail,
  planExpiringEmail,
  storagePurgeTomorrowEmail,
  trialEndingEmail,
  welcomeEmail,
  whatsappDisconnectedEmail,
} from './satsy-emails.js';

const all = () => [
  welcomeEmail({ name: 'Budi Santoso', dashboardUrl: 'https://satsy.id/dashboard' }),
  paymentReceivedEmail({
    name: 'Budi',
    tier: 'pro',
    period: 'monthly',
    amountIdr: 29000,
    method: 'QRIS',
    reference: 'T0001-ABC',
    paidAt: new Date('2026-09-14T03:00:00Z'),
    activeUntil: new Date('2026-10-14T03:00:00Z'),
    billingUrl: 'https://satsy.id/dashboard/billing',
  }),
  planExpiringEmail({
    name: 'Budi',
    tier: 'max',
    expiresAt: new Date('2026-09-17T03:00:00Z'),
    now: new Date('2026-09-14T03:00:00Z'),
    renewUrl: 'https://satsy.id/dashboard/billing',
  }),
  calendarDisconnectedEmail({ name: 'Budi', reconnectUrl: 'https://satsy.id/dashboard/settings' }),
  trialEndingEmail({
    name: 'Budi',
    expiresAt: new Date('2026-09-17T03:00:00Z'),
    now: new Date('2026-09-14T03:00:00Z'),
    subscribeUrl: 'https://satsy.id/langganan',
  }),
  planCanceledEmail({
    name: 'Budi',
    tier: 'pro',
    endsAt: new Date('2026-10-14T03:00:00Z'),
    resumeUrl: 'https://satsy.id/langganan',
  }),
  planEndedEmail({
    name: 'Budi',
    previous: 'trial',
    filesPurgeAt: new Date('2026-09-21T03:00:00Z'),
    subscribeUrl: 'https://satsy.id/langganan',
  }),
  storagePurgeTomorrowEmail({
    name: 'Budi',
    purgeAt: new Date('2026-09-15T03:00:00Z'),
    filesUrl: 'https://satsy.id/file',
  }),
  whatsappDisconnectedEmail({ name: 'Budi', settingsUrl: 'https://satsy.id/pengaturan' }),
  dataExportedEmail({
    name: 'Budi',
    format: 'json',
    exportedAt: new Date('2026-09-14T03:00:00Z'),
    privacyUrl: 'https://satsy.id/data-privasi',
  }),
  accountDeletedEmail({
    name: 'Budi',
    deletedAt: new Date('2026-09-14T03:00:00Z'),
    homeUrl: 'https://satsy.id/',
  }),
  paymentPendingEmail({
    name: 'Budi',
    tier: 'max',
    period: 'monthly',
    upgrade: false,
    amountIdr: 49000,
    method: 'BCA Virtual Account',
    payCode: '1234567890123456',
    expiresAt: new Date('2026-09-15T07:30:00Z'),
    checkoutUrl: 'https://satsy.id/checkout/pay-1',
  }),
];

describe('Satsy email templates', () => {
  it('never puts a user-supplied name into the HTML unescaped', () => {
    const { html, text } = welcomeEmail({
      name: '<script>alert(1)</script>',
      dashboardUrl: 'https://satsy.id/dashboard',
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(text).toContain('<script>');
  });

  it('formats money and dates the way an Indonesian reader expects', () => {
    const { subject, text } = all()[1]!;

    expect(subject).toBe('Pembayaran diterima, Satsy Pro aktif sampai 14 Oktober 2026');
    expect(text).toContain('Total: Rp29.000');
  });

  it('counts the days left on an expiring plan', () => {
    expect(all()[2]!.subject).toBe('Satsy Max kamu berakhir 3 hari lagi');
  });

  it('counts days by the calendar where the reader lives, not in 24-hour blocks', () => {
    const now = new Date('2026-09-14T16:00:00Z'); // 23.00 WIB on the 14th
    const email = (expiresAt: string) =>
      planExpiringEmail({ name: 'Budi', tier: 'pro', expiresAt: new Date(expiresAt), now, renewUrl: 'https://satsy.id/langganan' });

    expect(email('2026-09-14T16:30:00Z').subject).toBe('Satsy Pro kamu berakhir hari ini');
    expect(email('2026-09-15T02:00:00Z').subject).toBe('Satsy Pro kamu berakhir besok');
  });

  it('mentions the grace period only when the plan has one', () => {
    const base = { name: 'Budi', tier: 'pro' as const, expiresAt: new Date('2026-09-17T03:00:00Z'), renewUrl: 'https://satsy.id/langganan' };

    expect(planExpiringEmail({ ...base, graceDays: 3 }).text).toContain('masa tenggang 3 hari');
    expect(planExpiringEmail(base).text).not.toContain('masa tenggang');
  });

  it('tells a downgraded user when their files go, and says nothing of files they never had', () => {
    const base = { name: 'Budi', previous: 'pro' as const, subscribeUrl: 'https://satsy.id/langganan' };

    expect(planEndedEmail({ ...base, filesPurgeAt: new Date('2026-09-21T03:00:00Z') }).text).toContain(
      'File tersimpan dihapus permanen 21 September 2026.',
    );
    expect(planEndedEmail({ ...base, filesPurgeAt: null }).text).not.toContain('dihapus permanen');
  });

  it('puts the pay code and deadline of a pending payment in the email', () => {
    const { subject, text } = all().at(-1)!;

    expect(subject).toBe('Selesaikan pembayaran Satsy Max sebelum 15 September 2026 pukul 14.30 WIB');
    expect(text).toContain('Kode bayar: 1234567890123456');
    expect(text).toContain('Total: Rp49.000');
  });

  it.each(all().map((email) => [email.subject, email] as const))(
    '"%s" keeps the button link in the plain-text version and follows the copy rules',
    (_, email) => {
      expect(email.text).toMatch(/https:\/\/satsy\.id\//);
      expect(`${email.subject}\n${email.text}`).not.toMatch(/!|berhasil|mohon|silakan/i);
    },
  );

  it('refuses a button that points anywhere but http(s)', () => {
    expect(() =>
      renderEmail({
        subject: 's',
        preheader: 'p',
        heading: 'h',
        paragraphs: [],
        action: { label: 'x', url: 'javascript:alert(1)' },
        reason: 'r',
      }),
    ).toThrow('http(s)');
  });
});
