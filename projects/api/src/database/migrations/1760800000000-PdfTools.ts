import type { MigrationInterface, QueryRunner } from 'typeorm';

export class PdfTools1760800000000 implements MigrationInterface {
  name = 'PdfTools1760800000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "document_jobs" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "operation" text NOT NULL,
        "status" text NOT NULL DEFAULT 'running',
        "input_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "parameters" jsonb NOT NULL DEFAULT '{}'::jsonb,
        "output_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
        "error_code" text,
        "note" text,
        "input_bytes" bigint NOT NULL DEFAULT 0,
        "output_bytes" bigint NOT NULL DEFAULT 0,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_document_jobs" PRIMARY KEY ("id"),
        CONSTRAINT "fk_document_jobs_user" FOREIGN KEY ("user_id")
          REFERENCES "users" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_document_jobs_user_created"
      ON "document_jobs" ("user_id", "created_at" DESC)
    `);
    await queryRunner.query(`
      UPDATE "folders"
         SET "name" = 'Tools (lama ' || left("id"::text, 8) || ')'
       WHERE "parent_id" IS NULL
         AND "deleted_at" IS NULL
         AND "system_kind" IS NULL
         AND lower("name") = 'tools'
    `);
    await queryRunner.query(`
      INSERT INTO "folders" ("user_id", "name", "system_kind")
      SELECT "id", 'Tools', 'tools' FROM "users"
      ON CONFLICT DO NOTHING
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "document_jobs"');
    await queryRunner.query(`DELETE FROM "folders" WHERE "system_kind" = 'tools'`);
  }
}
