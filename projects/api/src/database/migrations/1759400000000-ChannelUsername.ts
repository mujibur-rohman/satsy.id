import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ChannelUsername1759400000000 implements MigrationInterface {
  name = 'ChannelUsername1759400000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "channel_links"
      ADD COLUMN "channel_username" text
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE "channel_links" DROP COLUMN "channel_username"
    `);
  }
}
