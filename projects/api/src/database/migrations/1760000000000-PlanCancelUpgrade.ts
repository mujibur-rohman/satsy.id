import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * F11 §8: a paid plan can be cancelled, and Pro can move up to Max mid-period.
 *
 * Cancelling refunds nothing. The plan keeps working until `plan_expires_at`
 * and then drops to free with no grace, since nobody who said stop needs three
 * more days to find the pay button. The mark lives on `users` next to the
 * expiry it qualifies, because that is the row every quota check already reads.
 *
 * An upgrade payment buys the price difference for the days left, not a new
 * period, so `apply` has to tell it apart from a purchase.
 */
export class PlanCancelUpgrade1760000000000 implements MigrationInterface {
  name = 'PlanCancelUpgrade1760000000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users" ADD COLUMN "plan_canceled_at" timestamptz
    `);
    await queryRunner.query(`
      ALTER TABLE "payments"
        ADD COLUMN "kind" text NOT NULL DEFAULT 'purchase'
        CONSTRAINT "payments_kind_check" CHECK ("kind" IN ('purchase', 'upgrade'))
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('ALTER TABLE "payments" DROP COLUMN "kind"');
    await queryRunner.query(
      'ALTER TABLE "users" DROP COLUMN "plan_canceled_at"',
    );
  }
}
