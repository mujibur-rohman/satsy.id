import type { MigrationInterface, QueryRunner } from 'typeorm';

/** A group has its own account-shaped storage principal for every agent tool. */
export class GroupWorkspaces1790553600000 implements MigrationInterface {
  name = 'GroupWorkspaces1790553600000';

  async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      ALTER TABLE groups ADD COLUMN workspace_user_id uuid UNIQUE REFERENCES users(id);
      ALTER TABLE users ADD COLUMN account_kind text NOT NULL DEFAULT 'personal'
        CHECK (account_kind IN ('personal', 'group'));

      INSERT INTO users (id, google_sub, email, display_name, timezone, locale,
                         plan, primary_channel, account_kind)
      SELECT gen_random_uuid(), 'group:' || g.id::text,
             'group-' || g.id::text || '@internal.invalid',
             COALESCE(g.title, 'Grup Satsy'), u.timezone, u.locale,
             'max', g.channel, 'group'
      FROM groups g JOIN users u ON u.id = g.owner_user_id
      WHERE g.owner_user_id IS NOT NULL
      ON CONFLICT (google_sub) DO NOTHING;

      UPDATE groups g SET workspace_user_id = u.id
      FROM users u WHERE u.google_sub = 'group:' || g.id::text;

      INSERT INTO user_preferences(user_id, persona)
      SELECT g.workspace_user_id, COALESCE(p.persona, 'ramah')
      FROM groups g LEFT JOIN user_preferences p ON p.user_id = g.owner_user_id
      WHERE g.workspace_user_id IS NOT NULL
      ON CONFLICT (user_id) DO NOTHING;

      INSERT INTO channel_links(user_id, channel, channel_user_id, verified_at, is_active)
      SELECT workspace_user_id, channel, channel_group_id, now(), status = 'active'
      FROM groups WHERE workspace_user_id IS NOT NULL
      ON CONFLICT (channel, channel_user_id) DO NOTHING;

      INSERT INTO items(id, user_id, kind, status, title, body, due_at, notified_at, created_at, updated_at)
      SELECT i.id, g.workspace_user_id, i.kind::item_kind, i.status::item_status,
             i.title, i.body, i.due_at, i.notified_at, i.created_at, i.created_at
      FROM group_items i JOIN groups g ON g.id = i.group_id
      WHERE g.workspace_user_id IS NOT NULL
      ON CONFLICT (id) DO NOTHING;

      UPDATE group_items SET status = 'cancelled'
      WHERE group_id IN (SELECT id FROM groups WHERE workspace_user_id IS NOT NULL)
        AND status = 'active';

      CREATE FUNCTION delete_group_workspace() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF OLD.workspace_user_id IS NOT NULL THEN
          DELETE FROM users WHERE id = OLD.workspace_user_id AND account_kind = 'group';
        END IF;
        RETURN OLD;
      END $$;
      CREATE TRIGGER groups_delete_workspace AFTER DELETE ON groups
        FOR EACH ROW EXECUTE FUNCTION delete_group_workspace();
    `);
  }

  async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`
      DROP TRIGGER IF EXISTS groups_delete_workspace ON groups;
      DROP FUNCTION IF EXISTS delete_group_workspace();
      ALTER TABLE groups DROP COLUMN workspace_user_id;
      DELETE FROM users WHERE account_kind = 'group';
      ALTER TABLE users DROP COLUMN account_kind;
    `);
  }
}
