import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 03-model-data.md §attachments, for the media half of F02.
 *
 * Three deliberate differences from the schema in that document, all of them
 * written back into it:
 *
 * 1. `storage_key` rather than `r2_key`. The object store is AWS S3, and a
 *    column named after one vendor is a lie the day it moves.
 * 2. `sha256` and `storage_key` are nullable, and the unique key is
 *    (user_id, sha256, source_message_id) rather than (user_id, sha256). One
 *    row per arrival, one object per hash: sending the same file twice still
 *    uploads and reads it once, but the second arrival is its own row instead
 *    of overwriting the record of the first. A file refused before it was ever
 *    downloaded has no hash at all, which is why the index is partial.
 * 3. `duration_seconds` and `extraction_error` are new. The first is what the
 *    speech-to-text bill is measured in; the second is why a file was refused,
 *    which decides what the user is told.
 *
 * `usage_counters.stt_seconds` arrives here too: transcription is the one
 * thing a user can spend real money on without the agent running at all.
 */
export class Attachments1757800000000 implements MigrationInterface {
  name = 'Attachments1757800000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE attachments (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id           UUID NOT NULL,
        item_id           UUID,

        storage_key       TEXT,
        filename          TEXT NOT NULL,
        mime_type         TEXT NOT NULL,
        size_bytes        BIGINT NOT NULL DEFAULT 0,
        sha256            TEXT,
        duration_seconds  INTEGER,

        extracted_text    TEXT,
        extraction_status TEXT NOT NULL DEFAULT 'pending',
        extraction_error  TEXT,

        channel_media_id  TEXT,
        source_message_id UUID,
        created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
        deleted_at        TIMESTAMPTZ,

        CONSTRAINT fk_attachments_user FOREIGN KEY (user_id)
          REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_attachments_item FOREIGN KEY (item_id)
          REFERENCES items(id) ON DELETE SET NULL,
        CONSTRAINT fk_attachments_source_message FOREIGN KEY (source_message_id)
          REFERENCES messages(id)
      )
    `);

    // Partial, because a refused file has no hash and two of those are not
    // the same file.
    await queryRunner.query(
      `CREATE UNIQUE INDEX uq_attachments_user_sha ON attachments (user_id, sha256, source_message_id)
       WHERE sha256 IS NOT NULL AND deleted_at IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_attachments_message ON attachments (source_message_id)
       WHERE deleted_at IS NULL`,
    );

    // The link 1757400000000-Memories.ts left open: the column was already
    // there, the table it points at was not.
    await queryRunner.query(
      `ALTER TABLE memories ADD CONSTRAINT fk_memories_source_attachment
       FOREIGN KEY (source_attachment_id) REFERENCES attachments(id) ON DELETE CASCADE`,
    );

    await queryRunner.query(
      `ALTER TABLE usage_counters ADD COLUMN stt_seconds INTEGER NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE usage_counters DROP COLUMN IF EXISTS stt_seconds`,
    );
    await queryRunner.query(
      `ALTER TABLE memories DROP CONSTRAINT IF EXISTS fk_memories_source_attachment`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS attachments`);
  }
}
