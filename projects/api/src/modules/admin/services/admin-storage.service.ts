import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';

@Injectable()
export class AdminStorageService {
  constructor(private readonly source: DataSource) {}

  /**
   * §4.6. F02 §12 aims for "a capture that became nothing" to be zero, and
   * these are the rows that prove or disprove it: every refused file still
   * gets a row, and `extraction_error` says why.
   */
  async summary() {
    const [
      byKind,
      byStatus,
      errors,
      stuck,
      storage,
      topUsers,
      rejectedTypes,
      pdfStatus,
      pdfErrors,
      pdfStuck,
    ] = await Promise.all([
      this.source.query<{ mimeGroup: string; day: string; count: string }[]>(`
          SELECT split_part(mime_type, '/', 1) AS "mimeGroup",
                 date_trunc('day', created_at) AS day,
                 count(*)::text AS count
            FROM attachments
           WHERE created_at > now() - interval '7 days' AND deleted_at IS NULL
           GROUP BY 1, 2 ORDER BY 2, 1
        `),
      this.source.query<{ status: string; count: string }[]>(`
          SELECT extraction_status AS status, count(*)::text AS count
            FROM attachments
           WHERE created_at > now() - interval '7 days' AND deleted_at IS NULL
           GROUP BY 1
        `),
      this.source.query<{ error: string; count: string }[]>(`
          SELECT extraction_error AS error, count(*)::text AS count
            FROM attachments
           WHERE extraction_error IS NOT NULL
             AND created_at > now() - interval '7 days' AND deleted_at IS NULL
           GROUP BY 1 ORDER BY 2 DESC
        `),
      this.source.query<{ count: string }[]>(`
          SELECT count(*)::text AS count FROM attachments
           WHERE extraction_status = 'pending' AND deleted_at IS NULL
             AND created_at < now() - interval '10 minutes'
        `),
      this.source.query<{ plan: string; bytes: string; files: string }[]>(`
          SELECT u.plan,
                 COALESCE(sum(a.size_bytes), 0)::text AS bytes,
                 count(a.*)::text AS files
            FROM users u
            LEFT JOIN attachments a
              ON a.user_id = u.id AND a.deleted_at IS NULL
           WHERE u.deleted_at IS NULL
           GROUP BY 1
        `),
      // User ids and sizes only. A filename is content.
      this.source.query<{ userId: string; bytes: string; files: string }[]>(`
          SELECT COALESCE(g.owner_user_id, a.user_id) AS "userId",
                 sum(size_bytes)::text AS bytes,
                 count(*)::text AS files
            FROM attachments a LEFT JOIN groups g ON g.workspace_user_id = a.user_id
           WHERE a.deleted_at IS NULL
           GROUP BY 1 ORDER BY sum(size_bytes) DESC
           LIMIT 20
        `),
      this.source.query<{ mimeType: string; count: string }[]>(`
          SELECT mime_type AS "mimeType", count(*)::text AS count
            FROM attachments
           WHERE extraction_error = 'unsupported'
             AND created_at > now() - interval '30 days'
           GROUP BY 1 ORDER BY 2 DESC LIMIT 10
        `),
      this.source.query<
        { operation: string; status: string; count: string }[]
      >(`
          SELECT operation, status, count(*)::text AS count
            FROM document_jobs
           WHERE created_at > now() - interval '7 days'
           GROUP BY operation, status ORDER BY operation, status
        `),
      this.source.query<
        { operation: string; errorCode: string; count: string }[]
      >(`
          SELECT operation, error_code AS "errorCode", count(*)::text AS count
            FROM document_jobs
           WHERE created_at > now() - interval '7 days'
             AND error_code IS NOT NULL
           GROUP BY operation, error_code ORDER BY count(*) DESC LIMIT 20
        `),
      this.source.query<{ count: string }[]>(`
          SELECT count(*)::text AS count
            FROM document_jobs
           WHERE status = 'running' AND created_at < now() - interval '10 minutes'
        `),
    ]);

    return {
      byKind,
      byStatus,
      errors,
      stuckPending: Number(stuck[0]?.count ?? 0),
      storageByPlan: storage,
      topUsers,
      rejectedTypes,
      pdf: {
        byOperationAndStatus: pdfStatus,
        errors: pdfErrors,
        stuckRunning: Number(pdfStuck[0]?.count ?? 0),
      },
    };
  }

  /** §4.6. Who loses files this week, and whether they were warned first. */
  async purgeSchedule() {
    const [upcoming, deletedThisWeek] = await Promise.all([
      this.source.query<
        {
          userId: string;
          plan: string;
          purgeAt: string;
          warnedAt: string | null;
          finalWarningAt: string | null;
        }[]
      >(`
        SELECT id AS "userId", plan,
               storage_purge_at AS "purgeAt",
               storage_purge_warned_at AS "warnedAt",
               storage_purge_final_warning_at AS "finalWarningAt"
          FROM users
         WHERE storage_purge_at IS NOT NULL
           AND storage_purge_at < now() + interval '7 days'
           AND deleted_at IS NULL
         ORDER BY storage_purge_at ASC
         LIMIT 200
      `),
      this.source.query<{ files: string; bytes: string }[]>(`
        SELECT count(*)::text AS files,
               COALESCE(sum(size_bytes), 0)::text AS bytes
          FROM attachments
         WHERE deleted_at > now() - interval '7 days'
      `),
    ]);

    return { upcoming, deletedThisWeek: deletedThisWeek[0] };
  }
}
