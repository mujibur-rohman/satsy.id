import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Two gaps F01 opens that 03-model-data.md does not cover yet.
 *
 * 1. `proactive_enabled` defaulted to true. F01 §4.4 and
 *    06-privasi-keamanan-pdp.md §3 both require consent to be an active
 *    choice, and onboarding writes the preferences row one screen at a time —
 *    so the survey screen would have created a row that says yes before the
 *    consent screen was ever shown. The default has to be the answer we are
 *    allowed to assume, which is no.
 *
 * 2. `onboarding_step` is new. F01 §7 requires a user who closes the tab to
 *    resume where they stopped, and the finished screens cannot be inferred:
 *    a skipped survey leaves no trace, and "chose the free plan" looks exactly
 *    like "was never asked".
 */
export class OnboardingState1757200000000 implements MigrationInterface {
  name = 'OnboardingState1757200000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE user_preferences ALTER COLUMN proactive_enabled SET DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE users ADD COLUMN onboarding_step TEXT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE users DROP COLUMN IF EXISTS onboarding_step`,
    );
    await queryRunner.query(
      `ALTER TABLE user_preferences ALTER COLUMN proactive_enabled SET DEFAULT true`,
    );
  }
}
