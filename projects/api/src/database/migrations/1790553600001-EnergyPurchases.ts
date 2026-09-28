import type { MigrationInterface, QueryRunner } from 'typeorm';

export class EnergyPurchases1790553600001 implements MigrationInterface {
  name = 'EnergyPurchases1790553600001';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE energy_usage ADD COLUMN purchased integer NOT NULL DEFAULT 0',
    );
    await runner.query('ALTER TABLE payments ADD COLUMN energy_units integer');
    await runner.query('ALTER TABLE payments ADD COLUMN energy_period date');
    await runner.query(
      'ALTER TABLE payments DROP CONSTRAINT payments_kind_check',
    );
    await runner.query(
      "ALTER TABLE payments ADD CONSTRAINT payments_kind_check CHECK (kind IN ('purchase', 'upgrade', 'energy'))",
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE payments DROP CONSTRAINT payments_kind_check',
    );
    await runner.query(
      "ALTER TABLE payments ADD CONSTRAINT payments_kind_check CHECK (kind IN ('purchase', 'upgrade'))",
    );
    await runner.query('ALTER TABLE payments DROP COLUMN energy_period');
    await runner.query('ALTER TABLE payments DROP COLUMN energy_units');
    await runner.query('ALTER TABLE energy_usage DROP COLUMN purchased');
  }
}
