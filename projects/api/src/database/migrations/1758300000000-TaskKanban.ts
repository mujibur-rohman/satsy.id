import type { MigrationInterface, QueryRunner } from 'typeorm';

export class TaskKanban1758300000000 implements MigrationInterface {
  name = 'TaskKanban1758300000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      `ALTER TYPE item_status ADD VALUE IF NOT EXISTS 'in_progress'`,
    );
    await runner.query(
      `ALTER TABLE items ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0`,
    );
    await runner.query(`DROP INDEX idx_items_stale`);
    await runner.query(
      `CREATE INDEX idx_items_stale ON items (user_id, updated_at) WHERE kind = 'task' AND status NOT IN ('done', 'snoozed', 'cancelled', 'archived') AND deleted_at IS NULL`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP INDEX idx_items_stale`);
    await runner.query(`DROP INDEX idx_items_due`);
    await runner.query(`DROP INDEX idx_items_user_kind`);
    await runner.query(`DROP INDEX idx_items_undelivered`);
    await runner.query(`ALTER TABLE items DROP COLUMN sort_order`);
    await runner.query(
      `UPDATE items SET status = 'active' WHERE status = 'in_progress'`,
    );
    await runner.query(`ALTER TYPE item_status RENAME TO item_status_old`);
    await runner.query(
      `CREATE TYPE item_status AS ENUM ('active', 'done', 'snoozed', 'cancelled', 'archived')`,
    );
    await runner.query(`ALTER TABLE items ALTER COLUMN status DROP DEFAULT`);
    await runner.query(
      `ALTER TABLE items ALTER COLUMN status TYPE item_status USING status::text::item_status`,
    );
    await runner.query(
      `ALTER TABLE items ALTER COLUMN status SET DEFAULT 'active'`,
    );
    await runner.query(`DROP TYPE item_status_old`);
    await runner.query(
      `CREATE INDEX idx_items_due ON items (due_at) WHERE status = 'active' AND deleted_at IS NULL AND due_at IS NOT NULL`,
    );
    await runner.query(
      `CREATE INDEX idx_items_user_kind ON items (user_id, kind, status) WHERE deleted_at IS NULL`,
    );
    await runner.query(
      `CREATE INDEX idx_items_stale ON items (user_id, updated_at) WHERE kind = 'task' AND status = 'active' AND deleted_at IS NULL`,
    );
    await runner.query(
      `CREATE INDEX idx_items_undelivered ON items (user_id, due_at) WHERE kind = 'reminder' AND status = 'active' AND deleted_at IS NULL AND notified_at IS NULL AND due_at IS NOT NULL`,
    );
  }
}
