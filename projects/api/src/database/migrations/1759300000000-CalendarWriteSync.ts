import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CalendarWriteSync1759300000000 implements MigrationInterface {
  name = 'CalendarWriteSync1759300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "calendar_event_links"
      ADD COLUMN "needs_push" boolean NOT NULL DEFAULT false
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "calendar_event_links" DROP COLUMN "needs_push"
    `);
  }
}
