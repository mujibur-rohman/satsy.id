import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Phase 0 schema (01-spesifikasi-produk.md §8): everything F01 onboarding and
 * the first agent tool need, and nothing else. `attachments`, `memories`,
 * `proactive_log`, `subscriptions`, `payments`, `usage_counters`, `wa_numbers`
 * and `audit_log` arrive with the features that use them.
 *
 * Written as SQL rather than generated, because a first migration generated
 * from entities loses the shape 03-model-data.md is explicit about. Constraint
 * and index names are spelled out and repeated on the entities, so
 * `npm run db:check` reports real drift and not naming noise.
 */
export class InitialSchema1757000000000 implements MigrationInterface {
  name = 'InitialSchema1757000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    // Enabled now, used by F06. Adding it later means a superuser step on a
    // production database at the worst possible moment.
    await queryRunner.query(`CREATE EXTENSION IF NOT EXISTS vector`);

    await queryRunner.query(`
      CREATE TABLE users (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        google_sub        TEXT UNIQUE NOT NULL,
        email             TEXT NOT NULL,
        display_name      TEXT,
        timezone          TEXT NOT NULL DEFAULT 'Asia/Jakarta',
        locale            TEXT NOT NULL DEFAULT 'id-ID',
        plan              TEXT NOT NULL DEFAULT 'free',
        plan_expires_at   TIMESTAMPTZ,
        trial_used_at     TIMESTAMPTZ,
        primary_channel   TEXT NOT NULL DEFAULT 'telegram',
        onboarded_at      TIMESTAMPTZ,
        created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
        deleted_at        TIMESTAMPTZ
      )
    `);

    await queryRunner.query(`
      CREATE TABLE user_preferences (
        user_id             UUID PRIMARY KEY,
        persona             TEXT NOT NULL DEFAULT 'ramah',
        proactive_enabled   BOOLEAN NOT NULL DEFAULT true,
        proactive_intensity TEXT NOT NULL DEFAULT 'normal',
        morning_brief_at    TIME NOT NULL DEFAULT '07:00',
        evening_review_at   TIME NOT NULL DEFAULT '21:00',
        quiet_hours_start   TIME NOT NULL DEFAULT '22:00',
        quiet_hours_end     TIME NOT NULL DEFAULT '06:00',
        weekend_proactive   BOOLEAN NOT NULL DEFAULT false,
        use_case            TEXT,
        role                TEXT,
        updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT fk_user_preferences_user FOREIGN KEY (user_id)
          REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    await queryRunner.query(`
      CREATE TABLE channel_links (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id           UUID NOT NULL,
        channel           TEXT NOT NULL,
        channel_user_id   TEXT NOT NULL,
        verified_at       TIMESTAMPTZ,
        is_active         BOOLEAN NOT NULL DEFAULT true,
        created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT uq_channel_links_identity UNIQUE (channel, channel_user_id),
        CONSTRAINT fk_channel_links_user FOREIGN KEY (user_id)
          REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX idx_channel_links_user ON channel_links (user_id) WHERE is_active`,
    );

    await queryRunner.query(`
      CREATE TABLE channel_link_codes (
        code           TEXT PRIMARY KEY,
        user_id        UUID NOT NULL,
        target_channel TEXT NOT NULL,
        expires_at     TIMESTAMPTZ NOT NULL,
        used_at        TIMESTAMPTZ,
        created_at     TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT fk_channel_link_codes_user FOREIGN KEY (user_id)
          REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    // Sweeping expired codes, and stopping a user from piling up live ones.
    await queryRunner.query(
      `CREATE INDEX idx_channel_link_codes_open ON channel_link_codes (user_id, expires_at) WHERE used_at IS NULL`,
    );

    await queryRunner.query(`
      CREATE TABLE messages (
        id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id            UUID NOT NULL,
        channel            TEXT NOT NULL,
        channel_message_id TEXT,
        direction          TEXT NOT NULL,
        role               TEXT NOT NULL,
        content            TEXT,
        media_refs         JSONB,
        proactive_kind     TEXT,
        proactive_batch_id UUID,
        tokens_in          INTEGER,
        tokens_out         INTEGER,
        cache_read_tokens  INTEGER,
        model              TEXT,
        cost_micro_usd     BIGINT,
        created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
        CONSTRAINT fk_messages_user FOREIGN KEY (user_id)
          REFERENCES users(id) ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX idx_messages_user_time ON messages (user_id, created_at DESC)`,
    );
    await queryRunner.query(
      `CREATE INDEX idx_messages_proactive ON messages (proactive_kind, created_at) WHERE proactive_kind IS NOT NULL`,
    );

    await queryRunner.query(
      `CREATE TYPE item_kind AS ENUM ('reminder', 'task', 'note', 'event', 'contact')`,
    );
    await queryRunner.query(
      `CREATE TYPE item_status AS ENUM ('active', 'done', 'snoozed', 'cancelled', 'archived')`,
    );

    await queryRunner.query(`
      CREATE TABLE items (
        id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id           UUID NOT NULL,
        kind              item_kind NOT NULL,
        status            item_status NOT NULL DEFAULT 'active',

        title             TEXT NOT NULL,
        body              TEXT,

        due_at            TIMESTAMPTZ,
        ends_at           TIMESTAMPTZ,
        all_day           BOOLEAN NOT NULL DEFAULT false,
        recurrence        TEXT,
        recurrence_until  TIMESTAMPTZ,

        priority          SMALLINT,
        tags              TEXT[] NOT NULL DEFAULT '{}',

        target_contact_id UUID,
        target_label      TEXT,

        last_nudged_at    TIMESTAMPTZ,
        nudge_count       SMALLINT NOT NULL DEFAULT 0,
        snoozed_until     TIMESTAMPTZ,
        completed_at      TIMESTAMPTZ,

        source_message_id UUID,
        created_by        TEXT NOT NULL DEFAULT 'ai',
        confidence        REAL,

        created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
        updated_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
        deleted_at        TIMESTAMPTZ,

        CONSTRAINT fk_items_user FOREIGN KEY (user_id)
          REFERENCES users(id) ON DELETE CASCADE,
        CONSTRAINT fk_items_target_contact FOREIGN KEY (target_contact_id)
          REFERENCES items(id) ON DELETE SET NULL,
        CONSTRAINT fk_items_source_message FOREIGN KEY (source_message_id)
          REFERENCES messages(id)
      )
    `);

    // These three carry the scheduler. Without them, scheduling turns into a
    // full scan as soon as the item count grows.
    await queryRunner.query(`
      CREATE INDEX idx_items_due ON items (due_at)
        WHERE status = 'active' AND deleted_at IS NULL AND due_at IS NOT NULL
    `);
    await queryRunner.query(`
      CREATE INDEX idx_items_user_kind ON items (user_id, kind, status)
        WHERE deleted_at IS NULL
    `);
    await queryRunner.query(`
      CREATE INDEX idx_items_stale ON items (user_id, updated_at)
        WHERE kind = 'task' AND status = 'active' AND deleted_at IS NULL
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS items`);
    await queryRunner.query(`DROP TYPE IF EXISTS item_status`);
    await queryRunner.query(`DROP TYPE IF EXISTS item_kind`);
    await queryRunner.query(`DROP TABLE IF EXISTS messages`);
    await queryRunner.query(`DROP TABLE IF EXISTS channel_link_codes`);
    await queryRunner.query(`DROP TABLE IF EXISTS channel_links`);
    await queryRunner.query(`DROP TABLE IF EXISTS user_preferences`);
    await queryRunner.query(`DROP TABLE IF EXISTS users`);
    // `vector` is deliberately left installed: dropping an extension is not
    // this migration's business, and another schema may already use it.
  }
}
