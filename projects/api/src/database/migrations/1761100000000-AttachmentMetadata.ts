import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Separates user-authored intent from AI-derived descriptions and OCR text. */
export class AttachmentMetadata1761100000000 implements MigrationInterface {
  name = 'AttachmentMetadata1761100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "attachments"
        ADD COLUMN "description" varchar(500),
        ADD COLUMN "detected_type" varchar(32),
        ADD COLUMN "source_caption" text,
        ADD CONSTRAINT "chk_attachments_detected_type" CHECK (
          "detected_type" IS NULL OR "detected_type" IN (
            'receipt', 'invoice', 'identity_document', 'contract', 'report',
            'form', 'table', 'screenshot', 'photo', 'document', 'other'
          )
        )
    `);
    // Existing files get a usable list description without pretending that a
    // content type was detected retroactively. New reads receive a real vision
    // description and detected type from the ingest worker.
    await queryRunner.query(`
      UPDATE "attachments"
         SET "description" = left(
           regexp_replace(trim("extracted_text"), '\\s+', ' ', 'g'),
           500
         )
       WHERE "extracted_text" IS NOT NULL
         AND trim("extracted_text") <> ''
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "attachments"
        DROP CONSTRAINT IF EXISTS "chk_attachments_detected_type",
        DROP COLUMN IF EXISTS "source_caption",
        DROP COLUMN IF EXISTS "detected_type",
        DROP COLUMN IF EXISTS "description"
    `);
  }
}
