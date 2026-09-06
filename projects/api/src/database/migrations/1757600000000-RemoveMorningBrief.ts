import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Remove the retired schedule without rewriting the already-applied initial migration. */
export class RemoveMorningBrief1757600000000 implements MigrationInterface {
  name = 'RemoveMorningBrief1757600000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE user_preferences DROP COLUMN morning_brief_at',
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(
      "ALTER TABLE user_preferences ADD COLUMN morning_brief_at TIME NOT NULL DEFAULT '07:00'",
    );
  }
}
