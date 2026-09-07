import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Makes memories the single source of truth for free-form notes. */
export class RemoveItemNotes1758500000000 implements MigrationInterface {
  name = 'RemoveItemNotes1758500000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      INSERT INTO memories (
        user_id, content, summary, kind, importance, tags,
        source_message_id, created_at, updated_at, deleted_at
      )
      SELECT
        user_id,
        COALESCE(NULLIF(body, ''), title),
        title,
        'note',
        3,
        tags,
        source_message_id,
        created_at,
        updated_at,
        deleted_at
      FROM items
      WHERE kind = 'note'
    `);

    await runner.query(`DELETE FROM items WHERE kind = 'note'`);
    await runner.query(`DROP INDEX IF EXISTS idx_items_user_kind`);
    await runner.query(`DROP INDEX IF EXISTS idx_items_stale`);
    await runner.query(`DROP INDEX IF EXISTS idx_items_undelivered`);
    await runner.query(`ALTER TYPE item_kind RENAME TO item_kind_with_note`);
    await runner.query(
      `CREATE TYPE item_kind AS ENUM ('reminder', 'task', 'event', 'contact')`,
    );
    await runner.query(
      `ALTER TABLE items ALTER COLUMN kind TYPE item_kind USING kind::text::item_kind`,
    );
    await runner.query(`DROP TYPE item_kind_with_note`);

    await runner.query(`
      CREATE INDEX idx_items_user_kind ON items (user_id, kind, status)
      WHERE deleted_at IS NULL
    `);
    await runner.query(`
      CREATE INDEX idx_items_stale ON items (user_id, updated_at)
      WHERE kind = 'task'
        AND status NOT IN ('done', 'snoozed', 'cancelled', 'archived')
        AND deleted_at IS NULL
    `);
    await runner.query(`
      CREATE INDEX idx_items_undelivered ON items (user_id, due_at)
      WHERE kind = 'reminder'
        AND status = 'active'
        AND deleted_at IS NULL
        AND notified_at IS NULL
        AND due_at IS NOT NULL
    `);

    await runner.query(`DROP INDEX IF EXISTS idx_memories_notes`);
    await runner.query(
      `CREATE INDEX idx_memories_list ON memories (user_id, updated_at DESC) WHERE deleted_at IS NULL`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP INDEX IF EXISTS idx_memories_list`);
    await runner.query(
      `CREATE INDEX idx_memories_notes ON memories (user_id, updated_at DESC) WHERE kind = 'note' AND deleted_at IS NULL`,
    );
    await runner.query(`ALTER TYPE item_kind ADD VALUE IF NOT EXISTS 'note'`);
  }
}
