import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';
import type { VaultConfig } from '../../config/configuration.js';

/**
 * AES-256-GCM. The frame, in order:
 *
 *   byte 0      format version
 *   bytes 1..13 iv (12 bytes, the size GCM is defined for)
 *   bytes 13..29 auth tag (16 bytes)
 *   bytes 29..  ciphertext
 *
 * Version 1 is the only one there is. It exists so that a future change of
 * algorithm can be told apart from the current one row by row, instead of
 * requiring every row to be rewritten before the new code can be deployed.
 */
const FORMAT_VERSION = 1;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = 1 + IV_BYTES + TAG_BYTES;

export class VaultUnavailableError extends Error {
  constructor() {
    super('Vault encryption key is not configured');
    this.name = 'VaultUnavailableError';
  }
}

export class VaultDecryptionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VaultDecryptionError';
  }
}

/**
 * The column-level layer F07 §4 adds on top of the volume's own encryption.
 *
 * What it honestly buys, and the wording matters because the product page
 * repeats it: a stolen database dump is not a stolen vault, and neither is a
 * backup, a replica, or a `SELECT` run by somebody with database access but no
 * secret manager access. What it does not buy is end-to-end encryption —
 * satsy holds the key, and F07 §4 says so out loud rather than implying
 * otherwise.
 *
 * The user id is the additional authenticated data. That binds a ciphertext to
 * the account it belongs to: a row copied from one user to another no longer
 * decrypts, so a mistake in a query cannot turn into somebody else's bank
 * number rendered on screen.
 */
@Injectable()
export class VaultCipher {
  private readonly logger = new Logger(VaultCipher.name);
  private readonly keys: Buffer[];

  constructor(config: ConfigService) {
    const { keys } = config.getOrThrow<VaultConfig>('vault');

    this.keys = keys.map((key) => Buffer.from(key, 'base64'));

    if (this.keys.length === 0) {
      this.logger.warn(
        'No VAULT_ENCRYPTION_KEY: the vault is unavailable on this instance',
      );
    }
  }

  get isConfigured(): boolean {
    return this.keys.length > 0;
  }

  /** How many keys are loaded. A rotation is finished when this is back to 1. */
  get keyCount(): number {
    return this.keys.length;
  }

  encrypt(plaintext: string, userId: string): Buffer {
    const [key] = this.keys;

    if (!key) {
      throw new VaultUnavailableError();
    }

    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, iv);

    cipher.setAAD(Buffer.from(userId, 'utf8'));

    const body = Buffer.concat([
      cipher.update(plaintext, 'utf8'),
      cipher.final(),
    ]);

    return Buffer.concat([
      Buffer.from([FORMAT_VERSION]),
      iv,
      cipher.getAuthTag(),
      body,
    ]);
  }

  /**
   * Every loaded key is tried, newest first. GCM's tag is what says whether a
   * key was the right one, so this cannot silently return garbage — a row
   * written under a retired key opens, and a row that opens under no key at
   * all is reported rather than guessed at.
   */
  decrypt(payload: Buffer, userId: string): string {
    if (this.keys.length === 0) {
      throw new VaultUnavailableError();
    }

    if (payload.length <= HEADER_BYTES) {
      throw new VaultDecryptionError('Vault payload is truncated');
    }

    if (payload[0] !== FORMAT_VERSION) {
      throw new VaultDecryptionError(
        `Unknown vault format version ${payload[0]}`,
      );
    }

    const iv = payload.subarray(1, 1 + IV_BYTES);
    const tag = payload.subarray(1 + IV_BYTES, HEADER_BYTES);
    const body = payload.subarray(HEADER_BYTES);
    const aad = Buffer.from(userId, 'utf8');

    for (const key of this.keys) {
      try {
        const decipher = createDecipheriv('aes-256-gcm', key, iv);

        decipher.setAAD(aad);
        decipher.setAuthTag(tag);

        return Buffer.concat([
          decipher.update(body),
          decipher.final(),
        ]).toString('utf8');
      } catch {
        // Wrong key, or a payload that was tampered with. Which of the two it
        // is only becomes knowable after every key has been tried.
        continue;
      }
    }

    throw new VaultDecryptionError(
      'No configured key opens this vault entry — check VAULT_ENCRYPTION_KEY',
    );
  }

  /**
   * True when `payload` was written under a key that is no longer the one used
   * for new writes. The re-encryption pass of F07 §8 uses this to find its
   * work without decrypting everything twice.
   */
  needsRotation(payload: Buffer, userId: string): boolean {
    const [current] = this.keys;

    if (!current || payload.length <= HEADER_BYTES) {
      return false;
    }

    const iv = payload.subarray(1, 1 + IV_BYTES);
    const tag = payload.subarray(1 + IV_BYTES, HEADER_BYTES);

    try {
      const decipher = createDecipheriv('aes-256-gcm', current, iv);

      decipher.setAAD(Buffer.from(userId, 'utf8'));
      decipher.setAuthTag(tag);
      decipher.update(payload.subarray(HEADER_BYTES));
      decipher.final();

      return false;
    } catch {
      return true;
    }
  }
}

/**
 * Constant time, for comparing a confirmation phrase. Not cryptography, but
 * the habit is worth keeping where a comparison guards a reveal.
 */
export function matchesPhrase(given: string, expected: string): boolean {
  const a = Buffer.from(given, 'utf8');
  const b = Buffer.from(expected, 'utf8');

  return a.length === b.length && timingSafeEqual(a, b);
}
