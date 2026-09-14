import { createHmac } from 'node:crypto';
import { BadRequestException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TripayGateway, normalize } from './tripay.gateway.js';

const privateKey = 'private-test-key';

function gateway() {
  return new TripayGateway(
    new ConfigService({
      billing: {
        tripayApiKey: 'api-key',
        tripayPrivateKey: privateKey,
        tripayMerchantCode: 'T0001',
        tripayChannel: 'BRIVA',
        tripayBaseUrl: 'https://tripay.co.id/api-sandbox',
      },
    }),
  );
}

function reply(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status });
}

const order = {
  merchantRef: 'satsy-1',
  amount: 29_000,
  method: 'QRIS2',
  item: { sku: 'SATSY-PRO-MONTHLY', name: 'Langganan satsy Pro Bulanan' },
  customer: { name: 'Ana', email: 'ana@example.test' },
  expiresAt: new Date('2026-09-14T10:15:00Z'),
  returnUrl: 'https://satsy.id/checkout/abc',
};

describe('TripayGateway', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('accepts only an exact HMAC of the raw callback body', () => {
    const subject = gateway();
    const body = Buffer.from('{"merchant_ref":"invoice-1","status":"PAID"}');
    const signature = createHmac('sha256', privateKey)
      .update(body)
      .digest('hex');

    expect(subject.verifyCallback(body, signature)).toBe(true);
    expect(subject.verifyCallback(Buffer.from(body + ' '), signature)).toBe(
      false,
    );
    expect(subject.verifyCallback(body, 'invalid')).toBe(false);
  });

  it('lists active channels by group, the configured one first, and caches them', async () => {
    const fetch = vi.fn().mockResolvedValue(
      reply(200, {
        success: true,
        message: '',
        data: [
          { group: 'E-Wallet', code: 'DANA', name: 'DANA', active: true },
          {
            group: 'E-Wallet',
            code: 'QRIS2',
            name: 'QRIS',
            active: true,
            minimum_amount: 1000,
            icon_url: 'http://insecure.test/qris.png',
          },
          {
            group: 'Virtual Account',
            code: 'BRIVA',
            name: 'BRI Virtual Account',
            active: true,
            icon_url: 'https://tripay.test/briva.png',
          },
          {
            group: 'Virtual Account',
            code: 'BNIVA',
            name: 'BNI',
            active: false,
          },
          { group: 'Credit Card', code: 'CC', name: 'Kartu', active: true },
        ],
      }),
    );
    vi.stubGlobal('fetch', fetch);
    const subject = gateway();

    const channels = await subject.channels();
    expect(channels.map((channel) => [channel.code, channel.group])).toEqual([
      ['BRIVA', 'virtual_account'],
      ['QRIS2', 'qris'],
      ['DANA', 'ewallet'],
    ]);
    expect(channels[0].iconUrl).toBe('https://tripay.test/briva.png');
    expect(channels[1]).toMatchObject({ iconUrl: null, minAmount: 1000 });

    await subject.channels();
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it('turns a refused transaction into a choose-another-method error', async () => {
    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        // No existing transaction for this merchant_ref.
        .mockResolvedValueOnce(
          reply(200, { success: true, message: '', data: [] }),
        )
        .mockResolvedValueOnce(
          reply(400, { success: false, message: 'Channel inactive' }),
        ),
    );

    await expect(gateway().charge(order)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('reports what satsy charged, not the fee added for the customer, as plain text', () => {
    const status = normalize({
      reference: 'T1',
      merchant_ref: 'satsy-1',
      amount: 33_250,
      fee_customer: 4_250,
      status: 'UNPAID',
      payment_method: 'BRIVA',
      payment_name: 'BRI Virtual Account',
      pay_code: '8888123',
      checkout_url: 'https://tripay.co.id/checkout/T1',
      qr_url: null,
      instructions: [
        {
          title: 'Internet Banking',
          steps: ['Masukkan <b>8888123</b>', '<br>', 'Bayar &amp; selesai'],
        },
      ],
    });

    expect(status).toMatchObject({
      amount: 29_000,
      method: 'BRIVA',
      payCode: '8888123',
      qrUrl: null,
      instructions: [
        {
          title: 'Internet Banking',
          steps: ['Masukkan 8888123', 'Bayar & selesai'],
        },
      ],
    });
  });
});
