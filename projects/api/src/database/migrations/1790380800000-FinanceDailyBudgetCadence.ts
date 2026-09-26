import type { MigrationInterface, QueryRunner } from 'typeorm';

export class FinanceDailyBudgetCadence1790380800000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE financial_budgets DROP CONSTRAINT financial_budgets_cadence_check');
    await runner.query("ALTER TABLE financial_budgets ADD CONSTRAINT financial_budgets_cadence_check CHECK (cadence IN ('daily', 'weekly', 'monthly'))");
  }

  async down(runner: QueryRunner): Promise<void> {
    // Preserve budget data: an old schema cannot represent a daily cadence.
    await runner.query("DO $$ BEGIN IF EXISTS (SELECT 1 FROM financial_budgets WHERE cadence = 'daily') THEN RAISE EXCEPTION 'Remove daily budgets before rolling back this migration'; END IF; END $$");
    await runner.query('ALTER TABLE financial_budgets DROP CONSTRAINT financial_budgets_cadence_check');
    await runner.query("ALTER TABLE financial_budgets ADD CONSTRAINT financial_budgets_cadence_check CHECK (cadence IN ('weekly', 'monthly'))");
  }
}
