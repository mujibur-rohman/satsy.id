import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import {
  Attachment,
  Folder,
  SYSTEM_FOLDERS,
  SYSTEM_FOLDER_NAMES,
  type SystemFolder,
} from '../../database/entities/index.js';
import { ScopedRepository } from '../../database/scoped.repository.js';

@Injectable()
export class FoldersRepository extends ScopedRepository<Folder> {
  constructor(@InjectRepository(Folder) repository: Repository<Folder>) {
    super(repository);
  }

  protected override get resourceLabel(): string {
    return 'Folder';
  }

  /** Every live folder of an account, ordered so the dashboard can build the tree in one pass. */
  all(userId: string): Promise<Folder[]> {
    return this.find(userId, { order: { name: 'ASC' } });
  }

  liveChildren(userId: string, parentId: string | null): Promise<Folder[]> {
    return this.find(userId, {
      where: { parentId: parentId === null ? IsNull() : parentId },
      order: { name: 'ASC' },
    });
  }

  /**
   * The system folders satsy files into, created on demand.
   *
   * Idempotent because it races with itself: a first message and a first visit
   * to the dashboard can arrive together, and the partial unique index is what
   * decides. A conflict means somebody else just made it, which is the wanted
   * outcome, so it is ignored rather than retried.
   */
  async ensureSystemFolders(userId: string): Promise<Folder[]> {
    const existing = await this.find(userId, {
      where: { systemKind: Not(IsNull()) },
    });

    if (
      SYSTEM_FOLDERS.some(
        (kind) => !existing.some((folder) => folder.systemKind === kind),
      )
    ) {
      await this.repository.query(
        `INSERT INTO folders (user_id, name, system_kind)
         SELECT $1, seed.name, seed.kind
           FROM (VALUES ${SYSTEM_FOLDERS.map(
             (kind, index) => `($${index * 2 + 2}, $${index * 2 + 3})`,
           ).join(', ')}) AS seed(name, kind)
          WHERE NOT EXISTS (
            SELECT 1 FROM folders f
             WHERE f.user_id = $1
               AND f.system_kind = seed.kind
               AND f.deleted_at IS NULL
          )
         ON CONFLICT DO NOTHING`,
        [
          userId,
          ...SYSTEM_FOLDERS.flatMap((kind) => [
            SYSTEM_FOLDER_NAMES[kind],
            kind,
          ]),
        ],
      );

      return this.find(userId, { where: { systemKind: Not(IsNull()) } });
    }

    return existing;
  }

  async systemFolderId(
    userId: string,
    kind: SystemFolder,
  ): Promise<string | null> {
    const folders = await this.ensureSystemFolders(userId);

    return folders.find((folder) => folder.systemKind === kind)?.id ?? null;
  }

  /**
   * Every folder below this one, deepest last, itself excluded.
   *
   * `includeTrashed` is what separates the two callers: a move has to see only
   * live folders to reject a loop, while a restore has to walk the trashed
   * subtree it is about to bring back.
   */
  async descendantIds(
    userId: string,
    folderId: string,
    includeTrashed = false,
  ): Promise<string[]> {
    const aliveOnly = includeTrashed ? '' : 'AND f.deleted_at IS NULL';
    const rows = await this.repository.query<{ id: string }[]>(
      `WITH RECURSIVE subtree AS (
         SELECT f.id
           FROM folders f
          WHERE f.parent_id = $2 AND f.user_id = $1 ${aliveOnly}
          UNION ALL
         SELECT f.id
           FROM folders f
           JOIN subtree s ON f.parent_id = s.id
          WHERE f.user_id = $1 ${aliveOnly}
       )
       SELECT id FROM subtree`,
      [userId, folderId],
    );

    return rows.map((row) => row.id);
  }

  /** The chain from a folder up to the top, nearest ancestor first. */
  async ancestors(userId: string, folderId: string): Promise<Folder[]> {
    const rows = await this.repository.query<Folder[]>(
      `WITH RECURSIVE chain AS (
         SELECT f.*, 0 AS depth
           FROM folders f
          WHERE f.id = (SELECT parent_id FROM folders WHERE id = $2 AND user_id = $1)
            AND f.user_id = $1
          UNION ALL
         SELECT f.*, c.depth + 1
           FROM folders f
           JOIN chain c ON f.id = c.parent_id
          WHERE f.user_id = $1
       )
       SELECT * FROM chain ORDER BY depth ASC`,
      [userId, folderId],
    );

    return rows;
  }

  /**
   * Trashes a folder and everything under it with one timestamp.
   *
   * The shared instant is the whole trick: it is what a restore matches on, so
   * a subtree that went into the trash together comes back together, and a
   * file deleted on its own an hour earlier stays deleted.
   */
  async trashSubtree(
    userId: string,
    folderId: string,
    ids: string[],
    at: Date,
  ): Promise<void> {
    const all = [folderId, ...ids];

    await this.repository.query(
      `UPDATE folders SET deleted_at = $3
        WHERE user_id = $1 AND deleted_at IS NULL AND id = ANY($2::uuid[])`,
      [userId, all, at],
    );
    await this.repository.manager.query(
      `UPDATE attachments SET deleted_at = $3
        WHERE user_id = $1 AND deleted_at IS NULL AND folder_id = ANY($2::uuid[])`,
      [userId, all, at],
    );
  }

  /** Undo of `trashSubtree`, matching on the instant it stamped. */
  async restoreSubtree(
    userId: string,
    folderId: string,
    ids: string[],
    at: Date,
  ): Promise<void> {
    const all = [folderId, ...ids];

    await this.repository.query(
      `UPDATE folders SET deleted_at = NULL
        WHERE user_id = $1 AND deleted_at = $3 AND id = ANY($2::uuid[])`,
      [userId, all, at],
    );
    await this.repository.manager.query(
      `UPDATE attachments SET deleted_at = NULL
        WHERE user_id = $1 AND deleted_at = $3 AND folder_id = ANY($2::uuid[])`,
      [userId, all, at],
    );
  }

  /** Puts the ancestors of a folder back, so a restore never lands somewhere invisible. */
  async restoreAncestors(userId: string, folderId: string): Promise<void> {
    await this.repository.query(
      `WITH RECURSIVE chain AS (
         SELECT f.id, f.parent_id
           FROM folders f
          WHERE f.id = (SELECT parent_id FROM folders WHERE id = $2 AND user_id = $1)
            AND f.user_id = $1
          UNION ALL
         SELECT f.id, f.parent_id
           FROM folders f
           JOIN chain c ON f.id = c.parent_id
          WHERE f.user_id = $1
       )
       UPDATE folders SET deleted_at = NULL
        WHERE user_id = $1 AND id IN (SELECT id FROM chain)`,
      [userId, folderId],
    );
  }

  /**
   * The trash lists what was thrown away, not everything that came with it —
   * a folder whose parent went into the trash in the same act is inside that
   * folder, and showing it again would offer a restore that means nothing.
   */
  trashedRoots(userId: string): Promise<Folder[]> {
    return this.repository
      .createQueryBuilder('folder')
      .withDeleted()
      .leftJoin(
        Folder,
        'parent',
        'parent.id = folder.parentId AND parent.userId = folder.userId',
      )
      .where('folder.userId = :userId', { userId })
      .andWhere('folder.deletedAt IS NOT NULL')
      .andWhere(
        '(folder.parentId IS NULL OR parent.deletedAt IS NULL OR parent.deletedAt <> folder.deletedAt)',
      )
      .orderBy('folder.deletedAt', 'DESC')
      .getMany();
  }

  /** How many live files sit directly in each folder, for the folder cards. */
  async fileCounts(userId: string): Promise<Map<string, number>> {
    const rows = await this.repository.manager
      .getRepository(Attachment)
      .createQueryBuilder('attachment')
      .select('attachment.folderId', 'folderId')
      .addSelect('COUNT(*)', 'count')
      .where('attachment.userId = :userId', { userId })
      .andWhere('attachment.folderId IS NOT NULL')
      .groupBy('attachment.folderId')
      .getRawMany<{ folderId: string; count: string }>();

    return new Map(rows.map((row) => [row.folderId, Number(row.count)]));
  }

  /** Whether a name is already taken by a live sibling. */
  siblingExists(
    userId: string,
    parentId: string | null,
    name: string,
    exceptId?: string,
  ): Promise<boolean> {
    const builder = this.scopedQueryBuilder(userId, 'folder')
      .andWhere('folder.deletedAt IS NULL')
      .andWhere('lower(folder.name) = lower(:name)', { name })
      .andWhere(
        parentId === null
          ? 'folder.parentId IS NULL'
          : 'folder.parentId = :parentId',
        parentId === null ? {} : { parentId },
      );

    if (exceptId) {
      builder.andWhere('folder.id <> :exceptId', { exceptId });
    }

    return builder.getExists();
  }
}
