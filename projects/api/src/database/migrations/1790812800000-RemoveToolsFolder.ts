import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Remove the built-in Tools folder without losing files or nested folders. */
export class RemoveToolsFolder1790812800000 implements MigrationInterface {
  name = 'RemoveToolsFolder1790812800000';

  async up(queryRunner: QueryRunner): Promise<void> {
    // The built-in folder owns the Indonesian name. Keep a user's existing
    // folder intact under a distinct name before renaming the system folder.
    await queryRunner.query(`
      UPDATE folders AS f
         SET name = 'Keuangan (lama ' || left(f.id::text, 8) || ')'
       WHERE f.parent_id IS NULL
         AND f.deleted_at IS NULL
         AND f.system_kind IS NULL
         AND lower(f.name) = 'keuangan'
    `);
    await queryRunner.query(`
      UPDATE folders SET name = 'Keuangan'
       WHERE system_kind = 'finance' AND deleted_at IS NULL
    `);

    // Direct outputs go to their kind's existing system folder. Include files
    // in the trash so restoring one never points at a deleted Tools row.
    await queryRunner.query(`
      UPDATE attachments AS a
         SET folder_id = destination.id
        FROM folders AS old, folders AS destination
       WHERE a.folder_id = old.id
         AND old.system_kind = 'tools'
         AND destination.user_id = old.user_id
         AND destination.deleted_at IS NULL
         AND destination.system_kind = CASE
               WHEN a.mime_type LIKE 'audio/%' THEN 'audio'
               WHEN a.mime_type LIKE 'image/%' THEN 'image'
               WHEN a.mime_type = 'text/uri-list' THEN 'link'
               ELSE 'document'
             END
    `);

    // An empty Tools folder can go away. A folder with user-created children
    // or an unmatched file becomes a regular folder, preserving its whole tree.
    await queryRunner.query(`
      DELETE FROM folders AS f
       WHERE f.system_kind = 'tools'
         AND NOT EXISTS (SELECT 1 FROM folders AS child WHERE child.parent_id = f.id)
         AND NOT EXISTS (SELECT 1 FROM attachments AS a WHERE a.folder_id = f.id)
    `);
    await queryRunner.query(`
      UPDATE folders AS f
         SET name = CASE
               WHEN EXISTS (
                 SELECT 1 FROM folders AS sibling
                  WHERE sibling.user_id = f.user_id
                    AND sibling.parent_id IS NULL
                    AND sibling.deleted_at IS NULL
                    AND lower(sibling.name) = 'hasil pdf'
               ) THEN 'Hasil PDF (lama ' || left(f.id::text, 8) || ')'
               ELSE 'Hasil PDF'
             END,
             system_kind = NULL
       WHERE f.system_kind = 'tools'
    `);
  }

  async down(): Promise<void> {
    throw new Error('The original Tools file locations cannot be reconstructed safely.');
  }
}
