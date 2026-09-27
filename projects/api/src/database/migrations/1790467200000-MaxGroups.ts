import type { MigrationInterface, QueryRunner } from 'typeorm';

export class MaxGroups1790467200000 implements MigrationInterface {
  name = 'MaxGroups1790467200000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE groups (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        owner_user_id uuid REFERENCES users(id) ON DELETE CASCADE,
        channel text NOT NULL DEFAULT 'telegram',
        channel_group_id text NOT NULL,
        title text,
        status text NOT NULL CHECK (status IN ('pending', 'active', 'left', 'suspended')),
        joined_at timestamptz NOT NULL DEFAULT now(),
        pending_expires_at timestamptz,
        activated_at timestamptz,
        left_at timestamptz,
        UNIQUE (channel, channel_group_id)
      );
      CREATE INDEX idx_groups_owner_active ON groups(owner_user_id) WHERE status = 'active';
      CREATE TABLE group_activation_requests (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        code_hash text NOT NULL UNIQUE,
        expires_at timestamptz NOT NULL,
        used_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE group_items (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        kind text NOT NULL CHECK (kind IN ('reminder', 'task', 'event')),
        title text NOT NULL,
        body text,
        due_at timestamptz,
        status text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'done', 'cancelled')),
        creator_channel_id text NOT NULL,
        creator_name text,
        source_message_id text NOT NULL,
        notified_at timestamptz,
        created_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (group_id, source_message_id)
      );
      CREATE INDEX idx_group_items_due ON group_items(due_at)
        WHERE status = 'active' AND notified_at IS NULL AND due_at IS NOT NULL;
      CREATE INDEX idx_group_items_group ON group_items(group_id, created_at DESC);
      CREATE TABLE group_turns (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        channel_message_id text NOT NULL,
        sender_channel_id text NOT NULL,
        sender_name text,
        content text NOT NULL,
        reply text,
        created_at timestamptz NOT NULL DEFAULT now(),
        completed_at timestamptz,
        UNIQUE (group_id, channel_message_id)
      );
      CREATE INDEX idx_group_turns_history ON group_turns(group_id, created_at DESC);
      CREATE TABLE group_usage (
        owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        period date NOT NULL,
        spent integer NOT NULL DEFAULT 0 CHECK (spent >= 0),
        PRIMARY KEY (owner_user_id, period)
      );
      CREATE TABLE group_member_usage (
        group_id uuid NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
        sender_channel_id text NOT NULL,
        day date NOT NULL,
        spent integer NOT NULL DEFAULT 0 CHECK (spent >= 0),
        PRIMARY KEY (group_id, sender_channel_id, day)
      );
      CREATE TABLE group_outbound (
        idempotency_key text PRIMARY KEY,
        telegram_message_id text NOT NULL,
        sent_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE group_cleanup (
        channel_group_id text PRIMARY KEY,
        created_at timestamptz NOT NULL DEFAULT now()
      );
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TABLE IF EXISTS group_cleanup;
      DROP TABLE group_outbound;
      DROP TABLE group_member_usage;
      DROP TABLE group_usage;
      DROP TABLE group_turns;
      DROP TABLE group_items;
      DROP TABLE group_activation_requests;
      DROP TABLE groups;
    `);
  }
}
