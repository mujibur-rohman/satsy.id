import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Turns the file list into a file manager: real folders, files that can be
 * moved between them, a trash, and share links.
 *
 * The backfill matters as much as the tables. Every account gets its four
 * system folders here rather than on next sign-in, and every file already
 * stored is filed into the one matching its MIME type — so the first time
 * somebody opens the new page it looks like it has always worked this way,
 * instead of showing an empty "Dokumen" beside a pile of loose files.
 */
export class FileFolders1759700000000 implements MigrationInterface {
  name = 'FileFolders1759700000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "folders" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "parent_id" uuid,
        "name" text NOT NULL,
        "system_kind" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "deleted_at" timestamptz,
        CONSTRAINT "pk_folders" PRIMARY KEY ("id"),
        CONSTRAINT "fk_folders_user" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE,
        CONSTRAINT "fk_folders_parent" FOREIGN KEY ("parent_id")
          REFERENCES "folders" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_folders_user_system"
      ON "folders" ("user_id", "system_kind")
      WHERE "system_kind" IS NOT NULL AND "deleted_at" IS NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_folders_parent"
      ON "folders" ("user_id", "parent_id")
      WHERE "deleted_at" IS NULL
    `);
    // Two folders with one name in one place is the ambiguity a file manager
    // cannot afford, and case is not the difference a person means when they
    // type "Kontrak" twice.
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_folders_sibling_name"
      ON "folders" ("user_id", COALESCE("parent_id", '00000000-0000-0000-0000-000000000000'::uuid), lower("name"))
      WHERE "deleted_at" IS NULL
    `);

    await queryRunner.query(`
      ALTER TABLE "attachments"
        ADD COLUMN "folder_id" uuid,
        ADD COLUMN "share_token" text,
        ADD COLUMN "shared_at" timestamptz,
        ADD CONSTRAINT "fk_attachments_folder" FOREIGN KEY ("folder_id")
          REFERENCES "folders" ("id") ON DELETE SET NULL
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_attachments_share_token"
      ON "attachments" ("share_token")
      WHERE "share_token" IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_attachments_folder"
      ON "attachments" ("user_id", "folder_id")
      WHERE "deleted_at" IS NULL
    `);

    await queryRunner.query(`
      INSERT INTO "folders" ("user_id", "name", "system_kind")
      SELECT "id", seed."name", seed."kind"
        FROM "users"
        CROSS JOIN (VALUES
          ('Suara', 'audio'),
          ('Foto', 'image'),
          ('Dokumen', 'document'),
          ('Tautan', 'link')
        ) AS seed("name", "kind")
    `);
    await queryRunner.query(`
      UPDATE "attachments" AS a
         SET "folder_id" = f."id"
        FROM "folders" AS f
       WHERE f."user_id" = a."user_id"
         AND f."system_kind" = CASE
               WHEN a."mime_type" LIKE 'audio/%' THEN 'audio'
               WHEN a."mime_type" LIKE 'image/%' THEN 'image'
               WHEN a."mime_type" = 'text/uri-list' THEN 'link'
               ELSE 'document'
             END
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP INDEX "idx_attachments_folder"');
    await queryRunner.query('DROP INDEX "uq_attachments_share_token"');
    await queryRunner.query(`
      ALTER TABLE "attachments"
        DROP CONSTRAINT "fk_attachments_folder",
        DROP COLUMN "shared_at",
        DROP COLUMN "share_token",
        DROP COLUMN "folder_id"
    `);
    await queryRunner.query('DROP TABLE "folders"');
  }
}
