import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * F11 §2 moves every plan to a single metered limit: energy.
 *
 * 1. `usage_counters` and its per-kind quotas (reminders and tasks a day,
 *    events a month, AI turns, speech seconds, file reads) are replaced by
 *    `energy_usage`, one monthly `spent` per user. Nothing is carried over:
 *    an AI turn and a unit of energy are not the same unit, and everyone
 *    starting the new system on a full tank is the only fair conversion.
 * 2. The trial is gone. Anyone still on one keeps nothing the Free plan does
 *    not give — the rest of their data stays exactly where it is.
 * 3. Energy refills on the day of the month a plan's period started, so
 *    `users.energy_anchor_at` records that day. Existing accounts inherit it
 *    from their live subscription, or from their signup date on Free.
 * 4. A file refused for want of energy is recorded as `energy`, not `quota`.
 */
export class EnergyPlans1760100000000 implements MigrationInterface {
  name = 'EnergyPlans1760100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "energy_usage" (
        "user_id" uuid NOT NULL,
        "period" date NOT NULL,
        "spent" integer NOT NULL DEFAULT 0,
        CONSTRAINT "energy_usage_pkey" PRIMARY KEY ("user_id", "period"),
        CONSTRAINT "energy_usage_user_id_fkey" FOREIGN KEY ("user_id")
          REFERENCES "users"("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query('DROP TABLE "usage_counters"');

    await queryRunner.query(`
      UPDATE "users"
         SET "plan" = 'free', "plan_expires_at" = NULL, "plan_canceled_at" = NULL
       WHERE "plan" = 'trial'
    `);
    await queryRunner.query('ALTER TABLE "users" DROP COLUMN "trial_used_at"');

    await queryRunner.query(`
      ALTER TABLE "users"
        ADD COLUMN "energy_anchor_at" timestamptz NOT NULL DEFAULT now()
    `);
    await queryRunner.query(`
      UPDATE "users" SET "energy_anchor_at" = COALESCE(
        (SELECT "current_period_start" FROM "subscriptions" WHERE "user_id" = "users"."id"),
        "created_at"
      )
    `);

    await queryRunner.query(`
      UPDATE "attachments" SET "extraction_error" = 'energy'
       WHERE "extraction_status" = 'skipped' AND "extraction_error" = 'quota'
    `);
  }

  /** The shape comes back; the counts and the trials do not. */
  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      UPDATE "attachments" SET "extraction_error" = 'quota'
       WHERE "extraction_status" = 'skipped' AND "extraction_error" = 'energy'
    `);
    await queryRunner.query(
      'ALTER TABLE "users" DROP COLUMN "energy_anchor_at"',
    );
    await queryRunner.query(
      'ALTER TABLE "users" ADD COLUMN "trial_used_at" timestamptz',
    );
    await queryRunner.query(`
      CREATE TABLE "usage_counters" (
        "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
        "period_kind" text NOT NULL DEFAULT 'month',
        "period" date NOT NULL,
        "ai_turns" integer NOT NULL DEFAULT 0,
        "trial_ai_turns" integer NOT NULL DEFAULT 0,
        "captures" integer NOT NULL DEFAULT 0,
        "stt_seconds" integer NOT NULL DEFAULT 0,
        "file_reads" integer NOT NULL DEFAULT 0,
        "reminders_created" integer NOT NULL DEFAULT 0,
        "tasks_created" integer NOT NULL DEFAULT 0,
        "events_created" integer NOT NULL DEFAULT 0,
        CONSTRAINT "usage_counters_pkey" PRIMARY KEY ("user_id", "period_kind", "period")
      )
    `);
    await queryRunner.query('DROP TABLE "energy_usage"');
  }
}
