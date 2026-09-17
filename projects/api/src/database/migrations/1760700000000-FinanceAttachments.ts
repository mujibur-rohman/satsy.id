import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Keeps a finance transaction's source file valid while allowing permanent deletion. */
export class FinanceAttachments1760700000000 implements MigrationInterface {
  name = 'FinanceAttachments1760700000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE financial_transactions
       ADD CONSTRAINT fk_financial_transactions_source_attachment
       FOREIGN KEY (source_attachment_id) REFERENCES attachments(id) ON DELETE SET NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_financial_transactions_source_attachment
       ON financial_transactions (source_attachment_id)
       WHERE source_attachment_id IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DROP INDEX IF EXISTS idx_financial_transactions_source_attachment`,
    );
    await queryRunner.query(
      `ALTER TABLE financial_transactions
       DROP CONSTRAINT IF EXISTS fk_financial_transactions_source_attachment`,
    );
  }
}
