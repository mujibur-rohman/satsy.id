import { createDecipheriv } from 'node:crypto';
import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Retire the feature without discarding existing encrypted notes or files.
 * Keep the old key available for this migration only. A missing/wrong key
 * aborts the transaction; encrypted data is never silently dropped.
 */
export class RemoveDocumentVault1758800000000 implements MigrationInterface {
  name = 'RemoveDocumentVault1758800000000';

  async up(runner: QueryRunner): Promise<void> {
    if (!runner.isTransactionActive) {
      throw new Error('Run this migration inside a transaction.');
    }
    await runner.query(
      'LOCK TABLE memories, attachments IN ACCESS EXCLUSIVE MODE',
    );
    const keys = (process.env.VAULT_ENCRYPTION_KEY ?? '')
      .split(',')
      .map((key) => key.trim())
      .filter(Boolean)
      .map((key) => Buffer.from(key, 'base64'));
    // Batches bound memory usage; include soft-deleted rows so restore/export
    // retains their original contents too.
    while (true) {
      const rows: { id: string; user_id: string; content_encrypted: Buffer }[] =
        await runner.query(
          'SELECT id, user_id, content_encrypted FROM memories WHERE is_vault = true ORDER BY id LIMIT 100',
        );
      if (!rows.length) break;
      for (const row of rows) {
        const content = decryptLegacy(row.content_encrypted, row.user_id, keys);
        await runner.query(
          `UPDATE memories SET content = $1, content_encrypted = NULL, is_vault = false WHERE id = $2`,
          [content, row.id],
        );
      }
    }
    await runner.query('DROP INDEX IF EXISTS idx_memories_vault');
    await runner.query('DROP INDEX IF EXISTS idx_attachments_vault');
    await runner.query(
      'ALTER TABLE memories DROP CONSTRAINT IF EXISTS memories_vault_shape',
    );
    await runner.query(
      'ALTER TABLE memories DROP COLUMN content_encrypted, DROP COLUMN is_vault',
    );
    await runner.query('ALTER TABLE attachments DROP COLUMN is_vault');
  }

  async down(): Promise<void> {
    // The former classification cannot be reconstructed after conversion.
    throw new Error(
      'Restore a pre-migration backup to reverse this data conversion.',
    );
  }
}

function decryptLegacy(
  payload: Buffer,
  userId: string,
  keys: Buffer[],
): string {
  if (payload?.length >= 29 && payload[0] === 1) {
    for (const key of keys) {
      try {
        const cipher = createDecipheriv(
          'aes-256-gcm',
          key,
          payload.subarray(1, 13),
        );
        cipher.setAAD(Buffer.from(userId, 'utf8'));
        cipher.setAuthTag(payload.subarray(13, 29));
        return Buffer.concat([
          cipher.update(payload.subarray(29)),
          cipher.final(),
        ]).toString('utf8');
      } catch {
        // Rotation may have left older rows under a previous key.
      }
    }
  }
  throw new Error(
    'Cannot convert encrypted data. Supply its original VAULT_ENCRYPTION_KEY before retrying the migration.',
  );
}
