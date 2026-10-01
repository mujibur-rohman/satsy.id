import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AdminDocumentJobMetrics1790899200000 implements MigrationInterface {
  name = 'AdminDocumentJobMetrics1790899200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE INDEX "idx_document_jobs_created_at"
      ON "document_jobs" ("created_at" DESC)
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_document_jobs_running_created_at"
      ON "document_jobs" ("created_at") WHERE "status" = 'running'
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP INDEX "idx_document_jobs_running_created_at"',
    );
    await queryRunner.query('DROP INDEX "idx_document_jobs_created_at"');
  }
}
