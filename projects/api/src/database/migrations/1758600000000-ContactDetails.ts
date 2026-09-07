import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds structured fields needed by the contacts page and agent tools. */
export class ContactDetails1758600000000 implements MigrationInterface {
  name = 'ContactDetails1758600000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE items ADD COLUMN contact_email TEXT`);
    await runner.query(`ALTER TABLE items ADD COLUMN contact_phone TEXT`);
    await runner.query(`ALTER TABLE items ADD COLUMN contact_company TEXT`);
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`ALTER TABLE items DROP COLUMN contact_company`);
    await runner.query(`ALTER TABLE items DROP COLUMN contact_phone`);
    await runner.query(`ALTER TABLE items DROP COLUMN contact_email`);
  }
}
