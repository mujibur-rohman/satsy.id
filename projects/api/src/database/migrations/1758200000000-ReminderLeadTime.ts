import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * F03 §4.4, generalised. A reminder fires at its due time, which for anything
 * needing preparation is already too late: "nge-gym jam 7" means leaving at
 * twenty to.
 *
 * `lead_minutes` is how long before `due_at` the heads-up goes out, and the
 * due message still goes out at the due time. NULL means one message, at the
 * hour, which is what every existing reminder was created expecting.
 *
 * Held in minutes rather than an interval because that is the unit users speak
 * in, and it keeps the whole range — 15 minutes to the H-2 days F03 asks for —
 * in one SMALLINT.
 */
export class ReminderLeadTime1758200000000 implements MigrationInterface {
  name = 'ReminderLeadTime1758200000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      ALTER TABLE items
        ADD COLUMN lead_minutes SMALLINT
          CONSTRAINT items_lead_minutes_range
          CHECK (lead_minutes IS NULL OR (lead_minutes > 0 AND lead_minutes <= 10080))
    `);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE items DROP COLUMN lead_minutes');
  }
}
