import type { MigrationInterface, QueryRunner } from 'typeorm';

export class WhatsAppGroups1790467200001 implements MigrationInterface {
  name = 'WhatsAppGroups1790467200001';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE group_activation_requests ADD COLUMN channel text NOT NULL DEFAULT 'telegram';
      ALTER TABLE group_cleanup DROP CONSTRAINT group_cleanup_pkey;
      ALTER TABLE group_cleanup ADD COLUMN channel text NOT NULL DEFAULT 'telegram';
      ALTER TABLE group_cleanup ADD PRIMARY KEY (channel, channel_group_id);
      ALTER TABLE group_outbound RENAME COLUMN telegram_message_id TO channel_message_id;
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE group_cleanup DROP CONSTRAINT group_cleanup_pkey;
      ALTER TABLE group_cleanup DROP COLUMN channel;
      ALTER TABLE group_cleanup ADD PRIMARY KEY (channel_group_id);
      ALTER TABLE group_activation_requests DROP COLUMN channel;
      ALTER TABLE group_outbound RENAME COLUMN channel_message_id TO telegram_message_id;
    `);
  }
}
