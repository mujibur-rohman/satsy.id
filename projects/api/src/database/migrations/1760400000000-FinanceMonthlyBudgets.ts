import type { MigrationInterface, QueryRunner } from 'typeorm';

export class FinanceMonthlyBudgets1760400000000 implements MigrationInterface {
  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE financial_budgets ADD COLUMN repeat_monthly boolean NOT NULL DEFAULT false',
    );
  }
  async down(runner: QueryRunner): Promise<void> {
    await runner.query(
      'ALTER TABLE financial_budgets DROP COLUMN repeat_monthly',
    );
  }
}
