import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager, IsNull, Not } from 'typeorm';
import {
  Attachment,
  User,
  UsageCounter,
} from '../../database/entities/index.js';
import type { UsagePeriodKind } from '../../database/entities/index.js';
import {
  inTransaction,
  transactionManager,
} from '../../database/transaction-context.js';
import {
  PLAN_LIMITS,
  TRIAL_AI_TURNS,
  planTier,
  type PlanTier,
} from '../users/plan.js';
import { isEnglishLocale } from '../../common/types/locale.type.js';
import { storagePurgeDate } from '../storage-retention/storage-retention.policy.js';

export { TRIAL_AI_TURNS };

/**
 * Voice note seconds and files read a month, on the plans that allow them at
 * all. The free plan is not in this table: F02 §4 refuses its media outright
 * rather than metering it, so there is no free budget to state.
 *
 * 05-unit-economics.md §4 budgets speech-to-text at roughly thirty short
 * notes a month for Pro and forty for Max, and flags the figure as
 * unverified. These sit above that and below the point where one person's
 * recordings outweigh their subscription. Measure in the closed beta before
 * treating either as product policy.
 */
export const PRO_STT_SECONDS = 60 * 60;
export const MAX_STT_SECONDS = 120 * 60;
export const PRO_FILE_READS = 300;
export const MAX_FILE_READS = 900;

export function speechSecondsLimit(tier: PlanTier): number {
  if (tier === 'max') return MAX_STT_SECONDS;
  return tier === 'pro' ? PRO_STT_SECONDS : 0;
}

export function fileReadLimit(tier: PlanTier): number {
  if (tier === 'max') return MAX_FILE_READS;
  return tier === 'pro' ? PRO_FILE_READS : 0;
}

/**
 * Every limit message a person can read, with the number filled in from the
 * plan rather than written into the sentence. F11 §2 changes these numbers
 * more often than it changes the wording, and a hard-coded "400" in copy is a
 * lie waiting for the next pricing decision.
 */
export const USAGE_COPY = {
  trialLimit: `Batas ${TRIAL_AI_TURNS} giliran AI selama trial sudah tercapai. Upgrade ke Pro untuk melanjutkan.`,
  freeTurnLimit: (limit: number): string =>
    `Kuota ${limit} giliran AI bulan ini sudah habis. Pesanmu tetap aku simpan. Upgrade ke Pro buat lanjut ngobrol.`,
  fairUse: (limit: number): string =>
    `Pemakaianmu sudah melewati ${limit} giliran bulan ini. Aku tetap bantu dengan model yang lebih hemat.`,
};

export const USAGE_COPY_EN: typeof USAGE_COPY = {
  trialLimit: `You have used all ${TRIAL_AI_TURNS} AI turns in your trial. Upgrade to Pro to continue.`,
  freeTurnLimit: (limit: number): string =>
    `You have used all ${limit} AI turns this month. I saved your message anyway. Upgrade to Pro to keep chatting.`,
  fairUse: (limit: number): string =>
    `You have passed ${limit} turns this month. I'll keep helping with a more efficient model.`,
};

export function usageCopy(locale: string | undefined): typeof USAGE_COPY {
  return isEnglishLocale(locale) ? USAGE_COPY_EN : USAGE_COPY;
}

/**
 * The start of the period a quota is counted against, **in the user's own
 * timezone**.
 *
 * Doing this in UTC was defensible while every quota was monthly — a month
 * boundary is seven hours out at worst. A daily quota in UTC would refill at
 * 07:00 for someone in WIB, which reads as broken rather than as a rounding
 * choice.
 *
 * `en-CA` is not decoration: it is the one widely available locale whose
 * short date format is already `YYYY-MM-DD`, which is what Postgres wants.
 */
export function usagePeriod(
  kind: UsagePeriodKind,
  timezone: string,
  now = new Date(),
): string {
  let local: string;

  try {
    local = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(now);
  } catch {
    // An unknown timezone must not stop someone from using the product; it
    // only means their day boundary is UTC until they fix the setting.
    local = now.toISOString().slice(0, 10);
  }

  return kind === 'month' ? local.slice(0, 7) + '-01' : local;
}

interface QuotaOutcome {
  allowed: boolean;
  used: number;
  limit: number | null;
}

@Injectable()
export class UsageService {
  constructor(private readonly source: DataSource) {}

  async withUser<T>(
    id: string,
    work: (user: User, manager: EntityManager) => Promise<T>,
  ): Promise<T> {
    const run = async (manager: EntityManager) => {
      const user = await manager
        .getRepository(User)
        .findOneOrFail({ where: { id }, lock: { mode: 'pessimistic_write' } });
      if (user.plan !== 'free' && planTier(user) === 'free') {
        const hasStoredFiles = await manager.getRepository(Attachment).exists({
          where: { userId: user.id, storageKey: Not(IsNull()) },
          withDeleted: true,
        });
        const purgeAt = hasStoredFiles ? storagePurgeDate() : null;
        await manager.getRepository(User).update(user.id, {
          plan: 'free',
          planExpiresAt: null,
          planCanceledAt: null,
          storagePurgeAt: purgeAt,
          storagePurgeWarnedAt: null,
          storagePurgeFinalWarningAt: null,
        });
        user.plan = 'free';
        user.planExpiresAt = null;
        user.planCanceledAt = null;
        user.storagePurgeAt = purgeAt;
        user.storagePurgeWarnedAt = null;
        user.storagePurgeFinalWarningAt = null;
      }
      return work(user, manager);
    };
    const manager = transactionManager();
    return manager ? run(manager) : inTransaction(this.source, run);
  }

  private async counter(
    user: User,
    kind: UsagePeriodKind,
    now: Date,
  ): Promise<UsageCounter | null> {
    const manager = transactionManager() ?? this.source.manager;
    return manager.getRepository(UsageCounter).findOneBy({
      userId: user.id,
      periodKind: kind,
      period: usagePeriod(kind, user.timezone, now),
    });
  }

  /**
   * Everything the dashboard and the prompt need to say what is left.
   *
   * Stock quotas — notes and contacts — are deliberately absent: they are
   * counted live from their own tables by the services that own them, because
   * a counter would drift on every delete (F11 §7).
   */
  async summary(user: User, now = new Date()) {
    const manager = transactionManager() ?? this.source.manager;
    const [month, day] = await Promise.all([
      this.counter(user, 'month', now),
      this.counter(user, 'day', now),
    ]);
    const [trial] = await manager.query(
      'SELECT COALESCE(SUM(trial_ai_turns),0)::integer AS used FROM usage_counters WHERE user_id=$1',
      [user.id],
    );

    const tier = planTier(user, now);
    const limits = PLAN_LIMITS[tier];

    return {
      tier,
      period: usagePeriod('month', user.timezone, now),
      day: usagePeriod('day', user.timezone, now),
      aiTurns: month?.aiTurns ?? 0,
      captures: month?.captures ?? 0,
      trialAiTurns: trial.used as number,
      sttSeconds: month?.sttSeconds ?? 0,
      fileReads: month?.fileReads ?? 0,
      eventsCreated: month?.eventsCreated ?? 0,
      remindersCreated: day?.remindersCreated ?? 0,
      tasksCreated: day?.tasksCreated ?? 0,
      limits: {
        trialAiTurns: TRIAL_AI_TURNS,
        aiTurns: limits.aiTurnsPerMonth,
        remindersPerDay: limits.remindersPerDay,
        tasksPerDay: limits.tasksPerDay,
        eventsPerMonth: limits.eventsPerMonth,
        notes: limits.notes,
        contacts: limits.contacts,
        storageBytes: limits.storageBytes,
        sttSeconds: speechSecondsLimit(tier),
        fileReads: fileReadLimit(tier),
      },
    };
  }

  private async increment(
    manager: EntityManager,
    userId: string,
    kind: UsagePeriodKind,
    period: string,
    column: string,
    by = 1,
  ): Promise<void> {
    await manager.query(
      `INSERT INTO usage_counters(user_id,period_kind,period,${column}) VALUES($1,$2,$3,$4)
    ON CONFLICT(user_id,period_kind,period) DO UPDATE SET ${column}=usage_counters.${column}+EXCLUDED.${column}`,
      [userId, kind, period, by],
    );
  }

  /**
   * Call inside the same transaction as the persisted agent reply.
   *
   * Three outcomes rather than two. `allowed: false` is a hard stop — the
   * trial is spent, or a free account has used its monthly budget. `cheap` is
   * a paid account past its fair-use line, which F11 §2 keeps serving on a
   * more efficient model rather than blocking, and `notify` fires exactly on
   * the turn that crosses it so the warning is said once and not on every
   * message afterwards.
   */
  async consumeTurn(user: User, now = new Date()) {
    return this.withUser(user.id, async (current, manager) => {
      const usage = await this.summary(current, now);
      const tier = usage.tier;
      const trial = current.plan === 'trial' && tier !== 'free';

      if (trial && usage.trialAiTurns >= TRIAL_AI_TURNS)
        return { allowed: false, cheap: false, notify: false, tier } as const;

      // A free account is stopped at its budget instead of being downgraded
      // to a cheaper model: there is no cheaper model left to fall back to,
      // since free traffic already runs on the economy routing of 05 §6.
      if (tier === 'free' && usage.aiTurns >= usage.limits.aiTurns)
        return { allowed: false, cheap: false, notify: false, tier } as const;

      await this.increment(
        manager,
        current.id,
        'month',
        usage.period,
        'ai_turns',
      );
      if (trial)
        await this.increment(
          manager,
          current.id,
          'month',
          usage.period,
          'trial_ai_turns',
        );

      const paid = tier !== 'free';
      return {
        allowed: true,
        // Free traffic is on economy routing from the first turn, not only
        // past a threshold (05 §6: this is a viability condition, not an
        // optimization).
        cheap: tier === 'free' || (paid && usage.aiTurns >= usage.limits.aiTurns),
        notify: paid && usage.aiTurns === usage.limits.aiTurns,
        tier,
      } as const;
    });
  }

  /** Reminders created today, against the free plan's 3 (F03 §3). */
  async consumeReminder(user: User, now = new Date()): Promise<QuotaOutcome> {
    return this.consumeDaily(user, now, 'reminders_created', (u) => ({
      used: u.remindersCreated,
      limit: u.limits.remindersPerDay,
    }));
  }

  /** Tasks created today: 3 free, 15 on Pro, uncapped on Max (F04 §3). */
  async consumeTask(user: User, now = new Date()): Promise<QuotaOutcome> {
    return this.consumeDaily(user, now, 'tasks_created', (u) => ({
      used: u.tasksCreated,
      limit: u.limits.tasksPerDay,
    }));
  }

  /**
   * Events created this calendar month: 3 free, 10 on Pro (F05 §3).
   *
   * Only events the user creates. Events pulled in from Google Calendar are
   * not counted — connecting a calendar is the paid feature, and letting the
   * import burn the quota it unlocks would be absurd.
   */
  async consumeEvent(user: User, now = new Date()): Promise<QuotaOutcome> {
    return this.withUser(user.id, async (current, manager) => {
      const usage = await this.summary(current, now);
      const limit = usage.limits.eventsPerMonth;
      if (limit !== null && usage.eventsCreated >= limit)
        return { allowed: false, used: usage.eventsCreated, limit };
      await this.increment(
        manager,
        current.id,
        'month',
        usage.period,
        'events_created',
      );
      return { allowed: true, used: usage.eventsCreated + 1, limit };
    });
  }

  private async consumeDaily(
    user: User,
    now: Date,
    column: string,
    read: (usage: Awaited<ReturnType<UsageService['summary']>>) => {
      used: number;
      limit: number | null;
    },
  ): Promise<QuotaOutcome> {
    return this.withUser(user.id, async (current, manager) => {
      const usage = await this.summary(current, now);
      const { used, limit } = read(usage);
      if (limit !== null && used >= limit)
        return { allowed: false, used, limit };
      await this.increment(manager, current.id, 'day', usage.day, column);
      return { allowed: true, used: used + 1, limit };
    });
  }

  /**
   * Voice note seconds, charged before the transcript rather than after.
   * Charging on success would let a file that fails on every attempt be paid
   * for three times and counted zero times.
   */
  async consumeSpeech(
    user: User,
    seconds: number,
    now = new Date(),
  ): Promise<boolean> {
    return this.withUser(user.id, async (current, manager) => {
      const usage = await this.summary(current, now);
      if (usage.limits.sttSeconds === 0) return false;
      if (usage.sttSeconds + seconds > usage.limits.sttSeconds) return false;
      await this.increment(
        manager,
        current.id,
        'month',
        usage.period,
        'stt_seconds',
        seconds,
      );
      return true;
    });
  }

  /** One file read by a model. Charged like speech: before the work, not after. */
  async consumeFileRead(user: User, now = new Date()): Promise<boolean> {
    return this.withUser(user.id, async (current, manager) => {
      const usage = await this.summary(current, now);
      if (usage.fileReads >= usage.limits.fileReads) return false;
      await this.increment(
        manager,
        current.id,
        'month',
        usage.period,
        'file_reads',
      );
      return true;
    });
  }

  /**
   * Items captured this month. Kept as an analytics counter only — what
   * actually limits creation is the per-kind quota of F11 §2, so this never
   * refuses.
   */
  async recordCapture(user: User, now = new Date()): Promise<void> {
    await this.withUser(user.id, async (current, manager) => {
      await this.increment(
        manager,
        current.id,
        'month',
        usagePeriod('month', current.timezone, now),
        'captures',
      );
    });
  }
}
