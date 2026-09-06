import type { MigrationInterface, QueryRunner } from 'typeorm';
export class UsageBilling1757700000000 implements MigrationInterface {
  name = 'UsageBilling1757700000000';
  async up(r: QueryRunner): Promise<void> {
    await r.query(
      `CREATE TABLE usage_counters(user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, period date NOT NULL, ai_turns integer NOT NULL DEFAULT 0, trial_ai_turns integer NOT NULL DEFAULT 0, captures integer NOT NULL DEFAULT 0, PRIMARY KEY(user_id,period))`,
    );
    await r.query(
      `CREATE TABLE subscriptions(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,plan text NOT NULL,status text NOT NULL DEFAULT 'active',price_idr integer NOT NULL,current_period_start timestamptz NOT NULL,current_period_end timestamptz NOT NULL,gateway text NOT NULL DEFAULT 'tripay',created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now())`,
    );
    await r.query(
      `CREATE TABLE payments(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,subscription_id uuid REFERENCES subscriptions(id),request_key uuid NOT NULL,plan text NOT NULL,amount_idr integer NOT NULL,status text NOT NULL DEFAULT 'pending',method text NOT NULL DEFAULT 'qris',gateway_order_id text NOT NULL UNIQUE,gateway_reference text UNIQUE,qr_url text,expires_at timestamptz NOT NULL,paid_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(user_id,request_key))`,
    );
  }
  async down(r: QueryRunner): Promise<void> {
    await r.query('DROP TABLE payments');
    await r.query('DROP TABLE subscriptions');
    await r.query('DROP TABLE usage_counters');
  }
}
