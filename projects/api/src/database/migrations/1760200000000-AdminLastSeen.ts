import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Admin app, §5.4: `users.last_seen_at`.
 *
 * Daily-active users and the "last seen" column of the admin user list both
 * ask the same question, and answering it from `messages` means a
 * `MAX(created_at)` subquery per row on every page load. One column written
 * at most every five minutes by the gateway replaces both.
 *
 * Backfilled from the newest inbound message so the first screen after the
 * deploy is not a page of blanks.
 */
export class AdminLastSeen1760200000000 implements MigrationInterface {
  name = 'AdminLastSeen1760200000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "users" ADD COLUMN "last_seen_at" timestamptz',
    );
    await queryRunner.query(`
      UPDATE "users" SET "last_seen_at" = (
        SELECT MAX("created_at") FROM "messages"
         WHERE "messages"."user_id" = "users"."id"
           AND "messages"."direction" = 'inbound'
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_users_last_seen" ON "users" ("last_seen_at")
        WHERE "deleted_at" IS NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_users_last_seen"');
    await queryRunner.query('ALTER TABLE "users" DROP COLUMN "last_seen_at"');
  }
}
