import type { ConfigService } from '@nestjs/config';
import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  VaultCipher,
  VaultDecryptionError,
  VaultUnavailableError,
} from './vault-cipher.js';

const key = () => randomBytes(32).toString('base64');

const cipherWith = (...keys: string[]): VaultCipher =>
  new VaultCipher({
    getOrThrow: () => ({ keys }),
  } as unknown as ConfigService);

const USER = 'e9a3f1d2-0000-4000-8000-000000000001';
const OTHER = 'e9a3f1d2-0000-4000-8000-000000000002';

describe('VaultCipher', () => {
  it('round trips text', () => {
    const cipher = cipherWith(key());
    const sealed = cipher.encrypt('1234567890', USER);

    expect(sealed.toString('utf8')).not.toContain('1234567890');
    expect(cipher.decrypt(sealed, USER)).toBe('1234567890');
  });

  it('never produces the same bytes twice for the same input', () => {
    const cipher = cipherWith(key());

    expect(cipher.encrypt('sama', USER)).not.toEqual(
      cipher.encrypt('sama', USER),
    );
  });

  /**
   * The user id is the AAD, so this is what stops a row that ends up under the
   * wrong `user_id` — a bad join, a copied fixture — from being readable.
   */
  it('refuses to open an entry under a different account', () => {
    const cipher = cipherWith(key());
    const sealed = cipher.encrypt('rahasia', USER);

    expect(() => cipher.decrypt(sealed, OTHER)).toThrow(VaultDecryptionError);
  });

  it('refuses a payload that was tampered with', () => {
    const cipher = cipherWith(key());
    const sealed = cipher.encrypt('rahasia', USER);

    sealed[sealed.length - 1] ^= 0xff;

    expect(() => cipher.decrypt(sealed, USER)).toThrow(VaultDecryptionError);
  });

  it('refuses a truncated payload rather than reading past the end', () => {
    const cipher = cipherWith(key());

    expect(() => cipher.decrypt(Buffer.from([1, 2, 3]), USER)).toThrow(
      VaultDecryptionError,
    );
  });

  describe('rotation (F07 §8)', () => {
    it('opens rows written under a retired key', () => {
      const retired = key();
      const before = cipherWith(retired);
      const sealed = before.encrypt('nomor lama', USER);

      const after = cipherWith(key(), retired);

      expect(after.decrypt(sealed, USER)).toBe('nomor lama');
      expect(after.needsRotation(sealed, USER)).toBe(true);
    });

    it('writes new rows under the first key', () => {
      const retired = key();
      const after = cipherWith(key(), retired);
      const sealed = after.encrypt('nomor baru', USER);

      expect(after.needsRotation(sealed, USER)).toBe(false);
      expect(() => cipherWith(retired).decrypt(sealed, USER)).toThrow(
        VaultDecryptionError,
      );
    });

    it('gives up loudly when no configured key opens a row', () => {
      const sealed = cipherWith(key()).encrypt('rahasia', USER);

      expect(() => cipherWith(key()).decrypt(sealed, USER)).toThrow(
        /VAULT_ENCRYPTION_KEY/,
      );
    });
  });

  /**
   * The refusal is the feature. An instance with no key must not decide that
   * storing a bank number in the clear is better than failing.
   */
  it('refuses to encrypt without a key', () => {
    const cipher = cipherWith();

    expect(cipher.isConfigured).toBe(false);
    expect(() => cipher.encrypt('rahasia', USER)).toThrow(
      VaultUnavailableError,
    );
  });
});
