import type { MigrationInterface, QueryRunner } from 'typeorm';

export class OnboardingNeeds1759000000000 implements MigrationInterface {
  name = 'OnboardingNeeds1759000000000';
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      "ALTER TABLE user_preferences ADD COLUMN needs text[] NOT NULL DEFAULT '{}' CHECK (needs <@ ARRAY['reminders', 'tasks', 'notes', 'files']::text[])",
    );
  }
  async down(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE user_preferences DROP COLUMN needs');
  }
}
