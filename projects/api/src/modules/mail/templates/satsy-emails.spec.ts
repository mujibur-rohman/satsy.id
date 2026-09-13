import { describe, expect, it } from 'vitest';
import { renderEmail } from './layout.js';
import {
  calendarDisconnectedEmail,
  paymentReceivedEmail,
  planExpiringEmail,
  welcomeEmail,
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

  it.each(all().map((email) => [email.subject, email] as const))(
    '"%s" keeps the button link in the plain-text version and follows the copy rules',
    (_, email) => {
      expect(email.text).toMatch(/https:\/\/satsy\.id\/dashboard/);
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
