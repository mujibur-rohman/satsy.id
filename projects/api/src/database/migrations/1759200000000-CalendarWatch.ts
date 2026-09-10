import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CalendarWatch1759200000000 implements MigrationInterface {
  name = 'CalendarWatch1759200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "calendar_connections"
        ADD COLUMN "watch_channel_id" uuid,
        ADD COLUMN "watch_resource_id" text,
        ADD COLUMN "watch_token_hash" text,
        ADD COLUMN "watch_expires_at" timestamptz
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_calendar_connections_watch_channel"
      ON "calendar_connections" ("watch_channel_id")
      WHERE "watch_channel_id" IS NOT NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'DROP INDEX "public"."uq_calendar_connections_watch_channel"',
    );
    await queryRunner.query(`
      ALTER TABLE "calendar_connections"
        DROP COLUMN "watch_expires_at",
        DROP COLUMN "watch_token_hash",
        DROP COLUMN "watch_resource_id",
        DROP COLUMN "watch_channel_id"
    `);
  }
}
