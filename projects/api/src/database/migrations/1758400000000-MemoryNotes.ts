import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds the ordering support used by the notes page; memory kinds use TEXT. */
export class MemoryNotes1758400000000 implements MigrationInterface {
  name = 'MemoryNotes1758400000000';

  async up(runner: QueryRunner): Promise<void> {
    await runner.query(
      `ALTER TABLE memories ADD COLUMN updated_at TIMESTAMPTZ NOT NULL DEFAULT now()`,
    );

    await runner.query(
      `CREATE INDEX idx_memories_notes ON memories (user_id, updated_at DESC) WHERE kind = 'note' AND deleted_at IS NULL`,
    );
  }

  async down(runner: QueryRunner): Promise<void> {
    await runner.query(`DROP INDEX idx_memories_notes`);
    await runner.query(`ALTER TABLE memories DROP COLUMN updated_at`);
  }
}
