import { createHmac } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import { TripayGateway } from './tripay.gateway.js';

describe('TripayGateway', () => {
  const privateKey = 'private-test-key';
  const gateway = new TripayGateway(
    new ConfigService({
      billing: {
        tripayApiKey: 'api-key',
        tripayPrivateKey: privateKey,
        tripayMerchantCode: 'T0001',
        tripayChannel: 'QRIS2',
        tripayBaseUrl: 'https://tripay.co.id/api-sandbox',
      },
    }),
  );

  it('accepts only an exact HMAC of the raw callback body', () => {
    const body = Buffer.from('{"merchant_ref":"invoice-1","status":"PAID"}');
    const signature = createHmac('sha256', privateKey)
      .update(body)
      .digest('hex');

    expect(gateway.verifyCallback(body, signature)).toBe(true);
    expect(gateway.verifyCallback(Buffer.from(body + ' '), signature)).toBe(
      false,
    );
    expect(gateway.verifyCallback(body, 'invalid')).toBe(false);
  });
});
