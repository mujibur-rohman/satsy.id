import type { MigrationInterface, QueryRunner } from 'typeorm';

/** SAT-1: remembers the day a user was last told in full that energy is spent. */
export class EnergyEmptyNotice1796601600000 implements MigrationInterface {
  name = 'EnergyEmptyNotice1796601600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "users" ADD COLUMN "energy_empty_told_at" timestamptz',
    );
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      'ALTER TABLE "users" DROP COLUMN "energy_empty_told_at"',
    );
  }
}
