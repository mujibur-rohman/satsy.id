import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * F07 — Brankas Dokumen & Data Penting.
 *
 * The spec puts `is_vault` and `body_encrypted` on `items`, which was right
 * when notes lived there. `RemoveItemNotes1758500000000` moved free-form text
 * to `memories`, and that is where a bank number or a NIK lands today — so the
 * vault columns follow the content rather than the sentence in the document.
 * `items` keeps only actionable records, and none of them hold a secret.
 *
 * The check constraint is the point of the design, not decoration: it makes it
 * impossible for any code path — including one written next year by somebody
 * who never read F07 — to leave vault content sitting in the plain `content`
 * column, or to leave an embedding of it behind for the routine search to find.
 */
export class DocumentVault1758700000000 implements MigrationInterface {
  name = 'DocumentVault1758700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE memories
        ADD COLUMN is_vault          BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN content_encrypted BYTEA
    `);

    // `content` is emptied rather than nulled: the full-text index is on
    // to_tsvector('indonesian', content), and a null would make every vault
    // row a special case in a query that has no business knowing about them.
    await queryRunner.query(`
      ALTER TABLE memories
        ADD CONSTRAINT memories_vault_shape CHECK (
          (is_vault = false AND content_encrypted IS NULL)
          OR
          (is_vault = true
            AND content_encrypted IS NOT NULL
            AND content = ''
            AND embedding IS NULL)
        )
    `);

    await queryRunner.query(`
      CREATE INDEX idx_memories_vault ON memories (user_id, updated_at DESC)
        WHERE is_vault AND deleted_at IS NULL
    `);

    await queryRunner.query(`
      ALTER TABLE attachments
        ADD COLUMN is_vault BOOLEAN NOT NULL DEFAULT false
    `);

    await queryRunner.query(`
      CREATE INDEX idx_attachments_vault ON attachments (user_id, created_at)
        WHERE is_vault AND deleted_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_attachments_vault`);
    await queryRunner.query(
      `ALTER TABLE attachments DROP COLUMN IF EXISTS is_vault`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS idx_memories_vault`);
    await queryRunner.query(
      `ALTER TABLE memories DROP CONSTRAINT IF EXISTS memories_vault_shape`,
    );
    await queryRunner.query(`
      ALTER TABLE memories
        DROP COLUMN IF EXISTS content_encrypted,
        DROP COLUMN IF EXISTS is_vault
    `);
  }
}
