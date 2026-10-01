import type { MigrationInterface, QueryRunner } from 'typeorm';

export class LandingVisits1790985600000 implements MigrationInterface {
  name = 'LandingVisits1790985600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "landing_visits" (
        "id" bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        "visitor_hash" char(64) NOT NULL,
        "visited_at" timestamptz NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(`
      CREATE INDEX "idx_landing_visits_time_visitor"
      ON "landing_visits" ("visited_at", "visitor_hash")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "landing_visits"');
  }
}
