import { createCipheriv, randomBytes } from 'node:crypto';
import type { QueryRunner } from 'typeorm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { RemoveDocumentVault1758800000000 } from './1758800000000-RemoveDocumentVault.js';

afterEach(() => vi.unstubAllEnvs());

function fixture(key: Buffer, userId = 'user-1') {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(Buffer.from(userId));
  const ciphertext = Buffer.concat([
    cipher.update('Catatan lama', 'utf8'),
    cipher.final(),
  ]);
  return Buffer.concat([Buffer.from([1]), iv, cipher.getAuthTag(), ciphertext]);
}

function runner(payload?: Buffer, userId = 'user-1') {
  let converted = false;
  const query = vi.fn(async (sql: string) => {
    if (sql.startsWith('SELECT'))
      return payload && !converted
        ? [{ id: 'note-1', user_id: userId, content_encrypted: payload }]
        : [];
    if (sql.startsWith('UPDATE')) converted = true;
    return [];
  });
  return { query, isTransactionActive: true } as unknown as QueryRunner;
}

describe('retiring encrypted storage without data loss', () => {
  it('recovers content with an older rotation key before dropping legacy columns', async () => {
    const key = randomBytes(32);
    vi.stubEnv(
      'VAULT_ENCRYPTION_KEY',
      `${randomBytes(32).toString('base64')},${key.toString('base64')}`,
    );
    const db = runner(fixture(key));
    await new RemoveDocumentVault1758800000000().up(db);
    expect(db.query).toHaveBeenCalledWith(
      expect.stringContaining('UPDATE memories SET content = $1'),
      ['Catatan lama', 'note-1'],
    );
    expect(db.query).toHaveBeenCalledWith(
      'ALTER TABLE attachments DROP COLUMN is_vault',
    );
    const statements = vi.mocked(db.query).mock.calls.map((call) => call[0]);
    expect(
      statements.findIndex((sql) => sql.startsWith('UPDATE')),
    ).toBeLessThan(
      statements.findIndex((sql) => sql.startsWith('ALTER TABLE')),
    );
  });

  it.each(['missing', 'wrong-owner', 'corrupt'])(
    'aborts before dropping data when decryption fails: %s',
    async (failure) => {
      const key = randomBytes(32);
      vi.stubEnv(
        'VAULT_ENCRYPTION_KEY',
        failure === 'missing' ? '' : key.toString('base64'),
      );
      const payload = fixture(key);
      if (failure === 'corrupt') payload[29] ^= 1;
      const db = runner(
        payload,
        failure === 'wrong-owner' ? 'user-2' : 'user-1',
      );
      await expect(
        new RemoveDocumentVault1758800000000().up(db),
      ).rejects.toThrow('Cannot convert encrypted data');
      expect(
        vi
          .mocked(db.query)
          .mock.calls.some(
            ([sql]) => sql.startsWith('ALTER') || sql.startsWith('UPDATE'),
          ),
      ).toBe(false);
    },
  );

  it('allows an empty installation to migrate without a legacy key', async () => {
    vi.stubEnv('VAULT_ENCRYPTION_KEY', '');
    const db = runner();
    await new RemoveDocumentVault1758800000000().up(db);
    expect(db.query).toHaveBeenCalledWith(
      'ALTER TABLE memories DROP COLUMN content_encrypted, DROP COLUMN is_vault',
    );
  });

  it('requires a transaction to protect against partial conversion', async () => {
    const db = runner();
    Object.assign(db, { isTransactionActive: false });
    await expect(new RemoveDocumentVault1758800000000().up(db)).rejects.toThrow(
      'transaction',
    );
    expect(db.query).not.toHaveBeenCalled();
  });
});
