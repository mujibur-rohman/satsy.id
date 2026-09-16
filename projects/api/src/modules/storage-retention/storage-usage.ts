import type { EntityManager } from 'typeorm';
import { PLAN_LIMITS } from '../users/plan.js';
import { storagePurgeDate } from './storage-retention.policy.js';

type Queryable = Pick<EntityManager, 'query'>;

/**
 * What the account is using, in bytes, counted the way it is billed: one
 * object per distinct `sha256`, because F07 §5 promises the same file sent
 * twice does not cost the allowance twice. Files that were refused before they
 * were uploaded have no key and take up nothing, and the trash is not counted.
 */
export async function storageUsedBytes(
  db: Queryable,
  userId: string,
): Promise<number> {
  const [row] = (await db.query(
    `SELECT COALESCE(SUM(size), 0)::bigint AS total
       FROM (
         SELECT MAX(size_bytes) AS size
           FROM attachments
          WHERE user_id = $1
            AND deleted_at IS NULL
            AND storage_key IS NOT NULL
            AND sha256 IS NOT NULL
          GROUP BY sha256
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
