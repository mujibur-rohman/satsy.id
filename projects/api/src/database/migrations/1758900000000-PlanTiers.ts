import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * The three-tier plan structure of F11 §2: Free, Pro, and the new Max.
 *
 * Three changes, and the middle one is the awkward part:
 *
 * 1. `users.plan` and the billing plans gain `max`. Both are text columns, so
 *    there is nothing to alter — the enum lives in TypeScript.
 *
 * 2. `usage_counters` gains a `period_kind`, because reminders and tasks are
 *    now capped per day while AI turns and events stay monthly. Every existing
 *    row is a monthly one, so the backfill is a constant, and the primary key
 *    has to be rebuilt to include the new column.
 *
 * 3. Free-plan memories stop expiring. F06 §2 inverts the old design — a
 *    limited number of permanent notes rather than unlimited notes that
 *    vanish after 30 days. Clearing `expires_at` is what makes that true for
 *    the people who are already here; leaving it set would delete their notes
 *    on a schedule the product no longer promises.
 */
export class PlanTiers1758900000000 implements MigrationInterface {
  name = 'PlanTiers1758900000000';

  public async up(r: QueryRunner): Promise<void> {
    await r.query(
      `ALTER TABLE usage_counters ADD COLUMN period_kind text NOT NULL DEFAULT 'month'`,
    );
    await r.query(
      `ALTER TABLE usage_counters ADD COLUMN reminders_created integer NOT NULL DEFAULT 0`,
    );
    await r.query(
      `ALTER TABLE usage_counters ADD COLUMN tasks_created integer NOT NULL DEFAULT 0`,
    );
    await r.query(
      `ALTER TABLE usage_counters ADD COLUMN events_created integer NOT NULL DEFAULT 0`,
    );
    await r.query(
      `ALTER TABLE usage_counters DROP CONSTRAINT usage_counters_pkey`,
    );
    await r.query(
      `ALTER TABLE usage_counters ADD CONSTRAINT usage_counters_pkey PRIMARY KEY (user_id, period_kind, period)`,
    );

    // F06 §2: notes are permanent on every plan now, free included.
    await r.query(
      `UPDATE memories SET expires_at = NULL WHERE expires_at IS NOT NULL`,
    );

    // No new index for the stock quotas. Notes and contacts are counted live
    // from their own tables rather than from a counter — a counter drifts on
    // every delete (F11 §7) — but `idx_items_user_kind` and
    // `idx_memories_user` are both already `(user_id, kind) WHERE deleted_at
    // IS NULL`, which is exactly the count either query makes.
  }

  public async down(r: QueryRunner): Promise<void> {
    await r.query(
      `ALTER TABLE usage_counters DROP CONSTRAINT usage_counters_pkey`,
    );
    await r.query(`DELETE FROM usage_counters WHERE period_kind <> 'month'`);
    await r.query(
      `ALTER TABLE usage_counters ADD CONSTRAINT usage_counters_pkey PRIMARY KEY (user_id, period)`,
    );
    await r.query(
      `ALTER TABLE usage_counters DROP COLUMN IF EXISTS events_created`,
    );
    await r.query(
      `ALTER TABLE usage_counters DROP COLUMN IF EXISTS tasks_created`,
    );
    await r.query(
      `ALTER TABLE usage_counters DROP COLUMN IF EXISTS reminders_created`,
    );
    await r.query(
      `ALTER TABLE usage_counters DROP COLUMN IF EXISTS period_kind`,
    );

    // Accounts on `max` have no meaning to the previous schema. Dropping them
    // to `pro` keeps them paid and served rather than silently free.
    await r.query(`UPDATE users SET plan = 'pro' WHERE plan = 'max'`);
    await r.query(
      `UPDATE subscriptions SET plan = replace(plan, 'max_', 'pro_') WHERE plan LIKE 'max_%'`,
    );
  }
}
