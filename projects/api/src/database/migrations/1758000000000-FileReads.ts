import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Files read by a model, counted. A photo or a PDF costs a model call whether
 * or not the user ends up with an item, so it is metered next to speech
 * rather than folded into the AI turn that follows it.
 */
export class FileReads1758000000000 implements MigrationInterface {
  name = 'FileReads1758000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE usage_counters ADD COLUMN file_reads INTEGER NOT NULL DEFAULT 0`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE usage_counters DROP COLUMN IF EXISTS file_reads`,
    );
  }
}
