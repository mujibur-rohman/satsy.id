import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ItemSourceIdempotency1760900000000 implements MigrationInterface {
  name = 'ItemSourceIdempotency1760900000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "items" ADD COLUMN "source_action_key" text',
    );
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_items_source_action"
      ON "items" ("source_message_id", "source_action_key")
      WHERE "source_message_id" IS NOT NULL
        AND "source_action_key" IS NOT NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "uq_items_source_action"');
    await queryRunner.query(
      'ALTER TABLE "items" DROP COLUMN "source_action_key"',
    );
  }
}
