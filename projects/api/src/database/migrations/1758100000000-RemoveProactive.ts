import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The proactive assistant (F08) and its quiet hours are gone. Nothing ever
 * read these columns — the evening review and the nudges were never built —
 * and the settings screen promised behaviour the product will not have.
 *
 * `proactive` also disappears as an onboarding step. Anyone parked on it is
 * moved back to `plan`, which puts `channels` next: the screen they would have
 * seen either way, and the only one whose completion means "onboarded".
 */
export class RemoveProactive1758100000000 implements MigrationInterface {
  name = 'RemoveProactive1758100000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      ALTER TABLE user_preferences
        DROP COLUMN proactive_enabled,
        DROP COLUMN proactive_intensity,
        DROP COLUMN evening_review_at,
        DROP COLUMN quiet_hours_start,
        DROP COLUMN quiet_hours_end,
        DROP COLUMN weekend_proactive
    `);
    // Written on every reschedule, read by nothing: the nudge that was going
    // to consume them was part of the same feature.
    await runner.query(`
      ALTER TABLE items
        DROP COLUMN last_nudged_at,
        DROP COLUMN nudge_count
    `);
    await runner.query(
      `UPDATE users SET onboarding_step = 'plan' WHERE onboarding_step = 'proactive'`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    // The consent itself cannot come back: which users had said yes is exactly
    // what the drop threw away, so everyone returns to the safe default.
    await runner.query(`
      ALTER TABLE user_preferences
        ADD COLUMN proactive_enabled   BOOLEAN NOT NULL DEFAULT false,
        ADD COLUMN proactive_intensity TEXT NOT NULL DEFAULT 'normal',
        ADD COLUMN evening_review_at   TIME NOT NULL DEFAULT '21:00',
        ADD COLUMN quiet_hours_start   TIME NOT NULL DEFAULT '22:00',
        ADD COLUMN quiet_hours_end     TIME NOT NULL DEFAULT '06:00',
        ADD COLUMN weekend_proactive   BOOLEAN NOT NULL DEFAULT false
    `);
    await runner.query(`
      ALTER TABLE items
        ADD COLUMN last_nudged_at TIMESTAMPTZ,
        ADD COLUMN nudge_count    SMALLINT NOT NULL DEFAULT 0
    `);
  }
}
