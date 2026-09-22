import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Makes a note's title contribute to the same lexical search as its body. */
export class MemoryTitleSearch1761000000000 implements MigrationInterface {
  name = 'MemoryTitleSearch1761000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX idx_memories_fts`);
    await queryRunner.query(
      `CREATE INDEX idx_memories_fts ON memories USING gin (to_tsvector('indonesian', coalesce(summary, '') || ' ' || content))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX idx_memories_fts`);
    await queryRunner.query(
      `CREATE INDEX idx_memories_fts ON memories USING gin (to_tsvector('indonesian', content))`,
    );
  }
}
