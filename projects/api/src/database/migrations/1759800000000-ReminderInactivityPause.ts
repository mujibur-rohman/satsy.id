import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * F12 §6: reminders stop after a stretch of silence.
 *
 * The index is not incidental. Deciding whether to pause means finding a
 * user's most recent *inbound* message, and inbound rows are the minority —
 * `idx_messages_user_time` would have to walk back over every reply satsy has
 * ever sent to that user before reaching one. A partial index on the inbound
 * rows alone turns that walk into a single lookup.
 */
export class ReminderInactivityPause1759800000000 implements MigrationInterface {
  name = 'ReminderInactivityPause1759800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" ADD COLUMN "reminders_paused_at" timestamptz
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_messages_user_inbound"
      ON "messages" ("user_id", "created_at" DESC)
      WHERE "direction" = 'inbound'
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_messages_user_inbound"');
    await queryRunner.query(
      'ALTER TABLE "users" DROP COLUMN "reminders_paused_at"',
    );
  }
}
