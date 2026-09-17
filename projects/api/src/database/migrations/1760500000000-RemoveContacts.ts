import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Removes the contact feature entirely: the `contact` item kind, its structured
 * fields, and the reminder-to-contact link (`target_contact_id` / `target_label`).
 */
export class RemoveContacts1760500000000 implements MigrationInterface {
  name = 'RemoveContacts1760500000000';

  async up(runner: QueryRunner): Promise<void> {
    // Reminders that pointed at a contact are ordinary reminders afterwards, so
    // dropping the link columns first is safe; `DELETE` below then only has to
    // clear the rows that are themselves contacts.
    await runner.query(
      `ALTER TABLE items DROP CONSTRAINT IF EXISTS fk_items_target_contact`,
    );
    await runner.query(`ALTER TABLE items DROP COLUMN IF EXISTS target_contact_id`);
    await runner.query(`ALTER TABLE items DROP COLUMN IF EXISTS target_label`);
    await runner.query(`ALTER TABLE items DROP COLUMN IF EXISTS contact_company`);
    await runner.query(`ALTER TABLE items DROP COLUMN IF EXISTS contact_phone`);
    await runner.query(`ALTER TABLE items DROP COLUMN IF EXISTS contact_email`);

    await runner.query(`DELETE FROM items WHERE kind = 'contact'`);

    // PostgreSQL stores the enum operators used by expression/partial indexes.
    // They still point at the renamed type and prevent the column cast below,
    // so remove every index that references `kind` and rebuild it afterwards.
    await runner.query(`DROP INDEX IF EXISTS idx_items_user_kind`);
    await runner.query(`DROP INDEX IF EXISTS idx_items_stale`);
    await runner.query(`DROP INDEX IF EXISTS idx_items_undelivered`);

    await runner.query(`ALTER TYPE item_kind RENAME TO item_kind_with_contact`);
    await runner.query(
      `CREATE TYPE item_kind AS ENUM ('reminder', 'task', 'event')`,
    );
    await runner.query(
      `ALTER TABLE items ALTER COLUMN kind TYPE item_kind USING kind::text::item_kind`,
    );
    await runner.query(`DROP TYPE item_kind_with_contact`);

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
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TYPE item_kind ADD VALUE IF NOT EXISTS 'contact'`);
    await runner.query(`ALTER TABLE items ADD COLUMN contact_email TEXT`);
    await runner.query(`ALTER TABLE items ADD COLUMN contact_phone TEXT`);
    await runner.query(`ALTER TABLE items ADD COLUMN contact_company TEXT`);
    await runner.query(`ALTER TABLE items ADD COLUMN target_label TEXT`);
    await runner.query(`ALTER TABLE items ADD COLUMN target_contact_id UUID`);
    await runner.query(
      `ALTER TABLE items ADD CONSTRAINT fk_items_target_contact FOREIGN KEY (target_contact_id) REFERENCES items(id) ON DELETE SET NULL`,
    );
  }
}
