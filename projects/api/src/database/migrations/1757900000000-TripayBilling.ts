import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Upgrade databases that ran the provider-neutral billing migration early. */
export class TripayBilling1757900000000 implements MigrationInterface {
  name = 'TripayBilling1757900000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE payments ADD COLUMN IF NOT EXISTS gateway_reference TEXT',
    );
    await runner.query(`
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conname = 'payments_gateway_reference_key'
        ) THEN
          ALTER TABLE payments ADD CONSTRAINT payments_gateway_reference_key
            UNIQUE (gateway_reference);
        END IF;
      END $$
    `);
    await runner.query(
      "ALTER TABLE subscriptions ALTER COLUMN gateway SET DEFAULT 'tripay'",
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(
      "ALTER TABLE subscriptions ALTER COLUMN gateway SET DEFAULT 'midtrans'",
    );
    await runner.query(
      'ALTER TABLE payments DROP COLUMN IF EXISTS gateway_reference',
    );
  }
}
