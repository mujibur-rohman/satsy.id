import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AgentTurns1757500000000 implements MigrationInterface {
  name = 'AgentTurns1757500000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(`
      CREATE TABLE agent_turns (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL,
        sequence BIGSERIAL NOT NULL,
        channel TEXT NOT NULL,
        channel_user_id TEXT NOT NULL,
        channel_message_id TEXT NOT NULL,
        inbound_message_id UUID NOT NULL,
        reply JSONB,
        failures INTEGER NOT NULL DEFAULT 0,
        completed_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT fk_agent_turn_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_agent_turn_message FOREIGN KEY (inbound_message_id) REFERENCES messages(id) ON DELETE CASCADE
      )
    `);
    await runner.query(
      `CREATE UNIQUE INDEX uq_agent_turn_identity ON agent_turns (user_id, channel, channel_user_id, channel_message_id)`,
    );
    await runner.query(
      `CREATE UNIQUE INDEX uq_agent_turn_sequence ON agent_turns (sequence)`,
    );
    await runner.query(
      `CREATE INDEX idx_agent_turn_pending ON agent_turns (user_id, sequence) WHERE completed_at IS NULL`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query('DROP TABLE agent_turns');
  }
}
