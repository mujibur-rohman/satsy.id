import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Include historical pending transactions in the automatic finance ledger. */
export class ConfirmFinancialTransactions1761200000000 implements MigrationInterface {
  name = 'ConfirmFinancialTransactions1761200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "financial_transactions"
         SET "status" = 'confirmed'
       WHERE "status" = 'needs_review'
    `);
  }

  async down(_queryRunner: QueryRunner): Promise<void> {
    // Previous review decisions cannot be reconstructed after confirmation.
  }
}
