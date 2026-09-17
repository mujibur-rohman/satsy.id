import type { MigrationInterface, QueryRunner } from 'typeorm';

export class FinanceBudgetCadence1760600000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query("ALTER TABLE financial_budgets ADD COLUMN cadence text CHECK (cadence IN ('weekly', 'monthly'))");
    await runner.query("UPDATE financial_budgets SET cadence = 'monthly' WHERE repeat_monthly = true");
  }
  async down(runner: QueryRunner): Promise<void> {
    await runner.query('ALTER TABLE financial_budgets DROP COLUMN cadence');
  }
}
