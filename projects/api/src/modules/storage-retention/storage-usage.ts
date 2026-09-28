import type { EntityManager } from 'typeorm';
import { PLAN_LIMITS } from '../users/plan.js';
import { storagePurgeDate } from './storage-retention.policy.js';

type Queryable = Pick<EntityManager, 'query'>;

/**
 * What the account is using, in bytes, counted the way it is billed: one
 * object per distinct content hash or storage key. Presigned uploads have no
 * server-calculated hash, while duplicate chat uploads share one hash. Files that were refused before they
 * were uploaded have no key and take up nothing, and the trash is not counted.
 */
export async function storageUsedBytes(
  db: Queryable,
  userId: string,
): Promise<number> {
  const [row] = (await db.query(
    `WITH owner AS (
       SELECT COALESCE(
         (SELECT owner_user_id FROM groups WHERE workspace_user_id = $1),
         $1::uuid
       ) AS id
     ), principals AS (
       SELECT id FROM owner
       UNION
       SELECT workspace_user_id FROM groups, owner
        WHERE owner_user_id = owner.id AND workspace_user_id IS NOT NULL
     )
     SELECT COALESCE(SUM(size), 0)::bigint AS total
       FROM (
         SELECT MAX(size_bytes) AS size
           FROM attachments
          WHERE user_id IN (SELECT id FROM principals)
            AND deleted_at IS NULL
            AND storage_key IS NOT NULL
          GROUP BY user_id, COALESCE(sha256, storage_key)
       ) AS distinct_objects`,
    [userId],
  )) as { total: string }[];

  return Number(row?.total ?? 0);
}

/**
 * The deadline an account gets on dropping to Free, or null.
 *
 * Free keeps files too, so a lapse only starts the clock when what is stored
 * is more than Free holds. Someone with a handful of voice notes loses nothing
 * and is told nothing.
 */
export async function freePlanPurgeDate(
  db: Queryable,
  userId: string,
  now = new Date(),
): Promise<Date | null> {
  const used = await storageUsedBytes(db, userId);

  return used > PLAN_LIMITS.free.storageBytes ? storagePurgeDate(now) : null;
}
