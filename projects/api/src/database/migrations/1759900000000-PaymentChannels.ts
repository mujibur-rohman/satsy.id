import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * F11 §3: checkout offers every active Tripay channel, not only QRIS.
 *
 * A virtual account has no QR to show, and an e-wallet only has Tripay's
 * hosted page, so each payment keeps what its channel handed back. The
 * history index serves the dashboard's newest-first list per user.
 */
export class PaymentChannels1759900000000 implements MigrationInterface {
  name = 'PaymentChannels1759900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "payments"
        ADD COLUMN "payment_name" text,
        ADD COLUMN "pay_code" text,
        ADD COLUMN "checkout_url" text,
        ADD COLUMN "instructions" jsonb
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_payments_user_created"
      ON "payments" ("user_id", "created_at" DESC)
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_payments_user_created"');
    await queryRunner.query(`
      ALTER TABLE "payments"
        DROP COLUMN "instructions",
        DROP COLUMN "checkout_url",
        DROP COLUMN "pay_code",
        DROP COLUMN "payment_name"
    `);
  }
}
