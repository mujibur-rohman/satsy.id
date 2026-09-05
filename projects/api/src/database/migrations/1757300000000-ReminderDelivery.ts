import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `items.notified_at` — when the due reminder for this item actually went out.
 *
 * F03 needs it twice over, and neither use can be satisfied from the columns
 * 03-model-data.md already has:
 *
 *   - A worker that dies mid-send must not send again on restart. `status`
 *     cannot stand in: a reminder that fired is not done, the user still has
 *     to act on it.
 *   - F03 §5 wants four reminders missed during an outage to arrive as one
 *     summary, which means asking "which of these was never delivered?".
 *
 * `last_nudged_at` is deliberately not reused. That column belongs to the
 * proactive nudges of F08, and overloading it would make "how long since we
 * last chased this task" answer a different question depending on the item.
 */
export class ReminderDelivery1757300000000 implements MigrationInterface {
  name = 'ReminderDelivery1757300000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE items ADD COLUMN notified_at TIMESTAMPTZ`,
    );

    // The sweep that collects reminders missed during an outage. Partial, so
    // it only carries the rows that could still be owed a message.
    await queryRunner.query(`
      CREATE INDEX idx_items_undelivered ON items (user_id, due_at)
        WHERE kind = 'reminder'
          AND status = 'active'
          AND deleted_at IS NULL
          AND notified_at IS NULL
          AND due_at IS NOT NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS idx_items_undelivered`);
    await queryRunner.query(
      `ALTER TABLE items DROP COLUMN IF EXISTS notified_at`,
    );
  }
}
