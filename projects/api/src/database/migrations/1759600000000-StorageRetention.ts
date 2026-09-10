import type { MigrationInterface, QueryRunner } from 'typeorm';

export class StorageRetention1759600000000 implements MigrationInterface {
  name = 'StorageRetention1759600000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN "storage_purge_at" timestamptz,
        ADD COLUMN "storage_purge_warned_at" timestamptz,
        ADD COLUMN "storage_purge_final_warning_at" timestamptz
    `);
    // Older account deletion kept an identity-bearing soft-delete tombstone.
    // The new hard-delete policy applies retroactively to those accounts.
    await queryRunner.query(
      'DELETE FROM "users" WHERE "deleted_at" IS NOT NULL',
    );
    await queryRunner.query(`
      CREATE INDEX "idx_users_storage_purge"
      ON "users" ("storage_purge_at")
      WHERE "storage_purge_at" IS NOT NULL AND "deleted_at" IS NULL
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_users_storage_purge"');
    await queryRunner.query(`
      ALTER TABLE "users"
        DROP COLUMN "storage_purge_final_warning_at",
        DROP COLUMN "storage_purge_warned_at",
        DROP COLUMN "storage_purge_at"
    `);
  }
}
