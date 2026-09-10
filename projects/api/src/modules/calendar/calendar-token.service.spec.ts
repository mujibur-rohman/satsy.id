import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { GoogleConfig } from '../../config/configuration.js';
import { CalendarTokenService } from './calendar-token.service.js';

const configWith = (google: GoogleConfig): ConfigService =>
  ({ getOrThrow: () => google }) as unknown as ConfigService;

describe('CalendarTokenService', () => {
  it('round-trips a refresh token without exposing it in the envelope', () => {
    const service = new CalendarTokenService(
      configWith({ calendarTokenKey: Buffer.alloc(32, 7).toString('base64') }),
    );

    const envelope = service.encrypt('refresh-token-secret');

    expect(envelope).toMatch(/^v1\./);
    expect(envelope).not.toContain('refresh-token-secret');
    expect(service.decrypt(envelope)).toBe('refresh-token-secret');
  });

  it('uses a fresh IV for every encryption', () => {
    const service = new CalendarTokenService(
      configWith({ calendarTokenKey: Buffer.alloc(32, 8).toString('base64') }),
    );

    expect(service.encrypt('same-token')).not.toBe(
      service.encrypt('same-token'),
    );
  });

  it('fails closed when the encryption key is absent', () => {
    const service = new CalendarTokenService(configWith({}));

    expect(service.isConfigured).toBe(false);
    expect(() => service.encrypt('token')).toThrow(ServiceUnavailableException);
  });

  it('rejects a modified authenticated envelope', () => {
    const service = new CalendarTokenService(
      configWith({ calendarTokenKey: Buffer.alloc(32, 9).toString('base64') }),
    );
    const envelope = service.encrypt('token');

    expect(() => service.decrypt(`${envelope}changed`)).toThrow();
  });
});
