import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import type { GoogleConfig } from '../../config/configuration.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';

const IV_BYTES = 12;

@Injectable()
export class CalendarTokenService {
  private readonly key: Buffer | null;

  constructor(config: ConfigService) {
    const encoded = config.getOrThrow<GoogleConfig>('google').calendarTokenKey;
    this.key = encoded ? Buffer.from(encoded, 'base64') : null;
  }

  get isConfigured(): boolean {
    return this.key?.length === 32;
  }

  encrypt(token: string): string {
    const key = this.requireKey();
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    const ciphertext = Buffer.concat([
      cipher.update(token, 'utf8'),
      cipher.final(),
    ]);

    return [
      'v1',
      iv.toString('base64url'),
      cipher.getAuthTag().toString('base64url'),
      ciphertext.toString('base64url'),
    ].join('.');
  }

  decrypt(envelope: string): string {
    const key = this.requireKey();
    const [version, iv, tag, ciphertext] = envelope.split('.');
    if (version !== 'v1' || !iv || !tag || !ciphertext) {
      throw new Error('INVALID_CALENDAR_TOKEN_ENVELOPE');
    }

    const decipher = createDecipheriv(
      'aes-256-gcm',
      key,
      Buffer.from(iv, 'base64url'),
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64url'));

    return Buffer.concat([
      decipher.update(Buffer.from(ciphertext, 'base64url')),
      decipher.final(),
    ]).toString('utf8');
  }

  private requireKey(): Buffer {
    if (!this.key || this.key.length !== 32) {
      throw new ServiceUnavailableException(API_ERRORS.googleNotConfigured);
    }

    return this.key;
  }
}
