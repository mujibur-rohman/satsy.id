import { MigrationInterface, QueryRunner } from 'typeorm';

export class FinancialLedger1760300000000 implements MigrationInterface {
  name = 'FinancialLedger1760300000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE TYPE "financial_type" AS ENUM ('income', 'expense')`);
    await queryRunner.query(`CREATE TYPE "financial_status" AS ENUM ('confirmed', 'needs_review')`);
    await queryRunner.query(`CREATE TABLE "financial_transactions" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "type" "financial_type" NOT NULL, "amount_idr" integer NOT NULL, "occurred_at" TIMESTAMP WITH TIME ZONE NOT NULL, "occurred_timezone" text NOT NULL, "merchant" text, "description" text, "category" text NOT NULL DEFAULT 'lainnya', "payment_source" text, "status" "financial_status" NOT NULL DEFAULT 'confirmed', "confidence" real, "source_message_id" uuid, "source_attachment_id" uuid, "provenance_snapshot" jsonb NOT NULL DEFAULT '{}', "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_financial_transactions" PRIMARY KEY ("id"), CONSTRAINT "financial_amount_positive" CHECK (amount_idr > 0), CONSTRAINT "fk_financial_transactions_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE)`);
    await queryRunner.query(`CREATE INDEX "idx_financial_transactions_user_time" ON "financial_transactions" ("user_id", "occurred_at")`);
    await queryRunner.query(`CREATE INDEX "idx_financial_transactions_user_category_time" ON "financial_transactions" ("user_id", "category", "occurred_at")`);
    await queryRunner.query(`CREATE TABLE "financial_budgets" ("id" uuid NOT NULL DEFAULT gen_random_uuid(), "user_id" uuid NOT NULL, "period_start" date NOT NULL, "period_end" date NOT NULL, "period_timezone" text NOT NULL, "category" text, "limit_idr" integer NOT NULL, "active" boolean NOT NULL DEFAULT true, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP WITH TIME ZONE, CONSTRAINT "PK_financial_budgets" PRIMARY KEY ("id"), CONSTRAINT "fk_financial_budgets_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE)`);
    await queryRunner.query(`CREATE INDEX "idx_financial_budgets_user_period" ON "financial_budgets" ("user_id", "period_start", "period_end")`);
    await queryRunner.query(`CREATE TABLE "financial_budget_notifications" ("budget_id" uuid NOT NULL, "period" date NOT NULL, "threshold" smallint NOT NULL, "user_id" uuid NOT NULL, "sent_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_financial_budget_notifications" PRIMARY KEY ("budget_id", "period", "threshold"), CONSTRAINT "fk_financial_budget_notifications_budget" FOREIGN KEY ("budget_id") REFERENCES "financial_budgets"("id") ON DELETE CASCADE, CONSTRAINT "fk_financial_budget_notifications_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE)`);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "financial_budget_notifications"`);
    await queryRunner.query(`DROP INDEX "idx_financial_budgets_user_period"`);
    await queryRunner.query(`DROP TABLE "financial_budgets"`);
    await queryRunner.query(`DROP INDEX "idx_financial_transactions_user_category_time"`);
    await queryRunner.query(`DROP INDEX "idx_financial_transactions_user_time"`);
    await queryRunner.query(`DROP TABLE "financial_transactions"`);
    await queryRunner.query(`DROP TYPE "financial_status"`);
    await queryRunner.query(`DROP TYPE "financial_type"`);
  }
}
