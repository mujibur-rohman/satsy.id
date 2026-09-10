import type { MigrationInterface, QueryRunner } from 'typeorm';

export class CalendarConnections1759100000000 implements MigrationInterface {
  name = 'CalendarConnections1759100000000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE "calendar_connections" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "provider" text NOT NULL DEFAULT 'google',
        "provider_account_id" text NOT NULL,
        "provider_account_email" text NOT NULL,
        "calendar_id" text NOT NULL DEFAULT 'primary',
        "encrypted_refresh_token" text NOT NULL,
        "granted_scopes" text[] NOT NULL DEFAULT '{}',
        "sync_token" text,
        "status" text NOT NULL DEFAULT 'active',
        "last_synced_at" timestamptz,
        "last_error_code" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_calendar_connections" PRIMARY KEY ("id"),
        CONSTRAINT "fk_calendar_connections_user"
          FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "ck_calendar_connections_provider"
          CHECK ("provider" = 'google'),
        CONSTRAINT "ck_calendar_connections_status"
          CHECK ("status" IN ('active', 'needs_reauth', 'disconnected', 'paused'))
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_calendar_connections_user_provider"
      ON "calendar_connections" ("user_id", "provider")
    `);
    await queryRunner.query(`
      CREATE TABLE "calendar_event_links" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" uuid NOT NULL,
        "connection_id" uuid NOT NULL,
        "item_id" uuid NOT NULL,
        "external_event_id" text NOT NULL,
        "external_etag" text,
        "external_updated_at" timestamptz,
        "origin" text NOT NULL DEFAULT 'google',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "pk_calendar_event_links" PRIMARY KEY ("id"),
        CONSTRAINT "fk_calendar_event_links_user"
          FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_calendar_event_links_connection"
          FOREIGN KEY ("connection_id") REFERENCES "calendar_connections"("id") ON DELETE CASCADE,
        CONSTRAINT "fk_calendar_event_links_item"
          FOREIGN KEY ("item_id") REFERENCES "items"("id") ON DELETE CASCADE,
        CONSTRAINT "ck_calendar_event_links_origin"
          CHECK ("origin" IN ('google', 'satsy'))
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_calendar_event_links_external"
      ON "calendar_event_links" ("connection_id", "external_event_id")
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX "uq_calendar_event_links_item"
      ON "calendar_event_links" ("item_id")
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query('DROP TABLE "calendar_event_links"');
    await queryRunner.query(
      'DROP INDEX "public"."uq_calendar_connections_user_provider"',
    );
    await queryRunner.query('DROP TABLE "calendar_connections"');
  }
}
