import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * 03-model-data.md §memories, and the feature is F06.
 *
 * Two search indexes, because the hybrid search needs both: vector search
 * alone fails on literal keys like an invoice number, and full text alone
 * fails on a paraphrase.
 *
 * `to_tsvector('indonesian', ...)` — verified present in PostgreSQL 16, and it
 * stems correctly ("tagihan" → "tagih", "dibayar" → "bayar"). The doc allowed
 * falling back to `simple`; that is not needed.
 */
export class Memories1757400000000 implements MigrationInterface {
  name = 'Memories1757400000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE memories (
        id                   UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id              UUID NOT NULL,

        content              TEXT NOT NULL,
        summary              TEXT,
        embedding            VECTOR(1024),

        kind                 TEXT NOT NULL,
        importance           SMALLINT NOT NULL DEFAULT 3,
        tags                 TEXT[] NOT NULL DEFAULT '{}',

        source_item_id       UUID,
        source_attachment_id UUID,
        source_message_id    UUID,

        last_accessed_at     TIMESTAMPTZ,
        access_count         INTEGER NOT NULL DEFAULT 0,

        expires_at           TIMESTAMPTZ,
        created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
        deleted_at           TIMESTAMPTZ,

        CONSTRAINT fk_memories_user FOREIGN KEY (user_id)
          REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_memories_source_item FOREIGN KEY (source_item_id)
          REFERENCES items(id) ON DELETE SET NULL,
        CONSTRAINT fk_memories_source_message FOREIGN KEY (source_message_id)
          REFERENCES messages(id)
      )
    `);

    await queryRunner.query(
      `CREATE INDEX idx_memories_embedding ON memories USING hnsw (embedding vector_cosine_ops)`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_memories_fts ON memories USING gin (to_tsvector('indonesian', content))`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_memories_user ON memories (user_id, kind) WHERE deleted_at IS NULL`,
    );
    // Sweeps the 30-day expiry the free plan writes (03 §migrasi & retensi).
    await queryRunner.query(
      `CREATE INDEX idx_memories_expiry ON memories (expires_at) WHERE expires_at IS NOT NULL AND deleted_at IS NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS memories`);
  }
}
