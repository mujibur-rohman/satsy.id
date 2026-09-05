import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * F01 §5 requires an audit entry every time proactive consent changes, and
 * 06-privasi-keamanan-pdp.md requires the same for exports and deletions.
 *
 * No foreign key on `user_id`: the log has to survive the account it describes.
 */
export class AuditLog1757100000000 implements MigrationInterface {
  name = 'AuditLog1757100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      CREATE TABLE audit_log (
        id          BIGSERIAL PRIMARY KEY,
        user_id     UUID,
        actor       TEXT NOT NULL,
        action      TEXT NOT NULL,
        target      TEXT,
        metadata    JSONB,
        ip_address  INET,
        created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
      )
    `);
    await queryRunner.query(
      `CREATE INDEX idx_audit_log_user_time ON audit_log (user_id, created_at DESC)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE IF EXISTS audit_log`);
  }
}
