import { Injectable } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { User, UsageCounter } from '../../database/entities/index.js';
import {
  inTransaction,
  transactionManager,
} from '../../database/transaction-context.js';
import { isProActive } from '../users/plan.js';
import { isEnglishLocale } from '../../common/types/locale.type.js';
export const FREE_CAPTURES = 20;
export const TRIAL_AI_TURNS = 150;
export const PRO_AI_TURNS = 400;
/**
 * Voice note minutes a month: 15 free, 60 on Pro.
 *
 * 05-unit-economics.md §4 budgets around ten minutes a month per user for
 * speech-to-text and flags the figure as unverified, so these are set above
 * that and below the point where one user's recordings outweigh their
 * subscription. Neither number is in a spec yet — measure in the closed beta
 * of F11 §1d before treating them as product policy.
 */
export const FREE_STT_SECONDS = 15 * 60;
export const PRO_STT_SECONDS = 60 * 60;
/**
 * Files a model reads for you in a month — photos and PDFs together: 30 free,
 * 300 on Pro. Same reasoning as the speech limits, and the same warning —
 * measure before treating either as product policy.
 */
export const FREE_FILE_READS = 30;
export const PRO_FILE_READS = 300;
export const USAGE_COPY = {
  trialLimit:
    'Batas 150 giliran AI selama trial sudah tercapai. Upgrade ke Pro untuk melanjutkan.',
  fairUse:
    'Pemakaianmu sudah melewati 400 giliran bulan ini. Aku tetap bantu dengan model yang lebih hemat.',
  captureLimit:
    'Kuota 20 capture bulan ini sudah habis. Upgrade ke Pro untuk menambah item baru.',
};
export const USAGE_COPY_EN: typeof USAGE_COPY = {
  trialLimit:
    'You have used all 150 AI turns in your trial. Upgrade to Pro to continue.',
  fairUse:
    'You have passed 400 turns this month. I’ll keep helping with a more efficient model.',
  captureLimit:
    'You have used all 20 captures this month. Upgrade to Pro to add more items.',
};
export function usageCopy(locale: string | undefined): typeof USAGE_COPY {
  return isEnglishLocale(locale) ? USAGE_COPY_EN : USAGE_COPY;
}
/** Calendar months use UTC, so changing a timezone cannot reset a quota. */
export function usagePeriod(now = new Date()): string {
  return now.toISOString().slice(0, 7) + '-01';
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
      if (user.plan !== 'free' && !isProActive(user)) {
        await manager.getRepository(User).update(user.id, {
          plan: 'free',
          planExpiresAt: null,
        });
        user.plan = 'free';
        user.planExpiresAt = null;
      }
      return work(user, manager);
    };
    const manager = transactionManager();
    return manager ? run(manager) : inTransaction(this.source, run);
  }
  async summary(user: User, now = new Date()) {
    const manager = transactionManager() ?? this.source.manager;
    const counter = await manager
      .getRepository(UsageCounter)
      .findOneBy({ userId: user.id, period: usagePeriod(now) });
    const [trial] = await manager.query(
      'SELECT COALESCE(SUM(trial_ai_turns),0)::integer AS used FROM usage_counters WHERE user_id=$1',
      [user.id],
    );
    return {
      period: usagePeriod(now),
      aiTurns: counter?.aiTurns ?? 0,
      captures: counter?.captures ?? 0,
      trialAiTurns: trial.used,
      sttSeconds: counter?.sttSeconds ?? 0,
      fileReads: counter?.fileReads ?? 0,
      limits: {
        captures: isProActive(user, now) ? null : FREE_CAPTURES,
        trialAiTurns: TRIAL_AI_TURNS,
        proAiTurns: PRO_AI_TURNS,
        sttSeconds: isProActive(user, now) ? PRO_STT_SECONDS : FREE_STT_SECONDS,
        fileReads: isProActive(user, now) ? PRO_FILE_READS : FREE_FILE_READS,
      },
    };
  }
  /** Call inside the same transaction as the persisted agent reply. */
  async consumeTurn(user: User, now = new Date()) {
    return this.withUser(user.id, async (current, manager) => {
      const usage = await this.summary(current, now);
      const trial = current.plan === 'trial' && isProActive(current, now);
      if (trial && usage.trialAiTurns >= TRIAL_AI_TURNS)
        return { allowed: false, cheap: false, notify: false };
      await manager.query(
        `INSERT INTO usage_counters(user_id,period,ai_turns,trial_ai_turns) VALUES($1,$2,1,$3)
    ON CONFLICT(user_id,period) DO UPDATE SET ai_turns=usage_counters.ai_turns+1,trial_ai_turns=usage_counters.trial_ai_turns+EXCLUDED.trial_ai_turns`,
        [current.id, usage.period, trial ? 1 : 0],
      );
      const pro = current.plan === 'pro' && isProActive(current, now);
      return {
        allowed: true,
        cheap: pro && usage.aiTurns >= PRO_AI_TURNS,
        notify: pro && usage.aiTurns === PRO_AI_TURNS,
      };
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
      if (usage.sttSeconds + seconds > usage.limits.sttSeconds) return false;
      await manager.query(
        `INSERT INTO usage_counters(user_id,period,stt_seconds) VALUES($1,$2,$3)
    ON CONFLICT(user_id,period) DO UPDATE SET stt_seconds=usage_counters.stt_seconds+EXCLUDED.stt_seconds`,
        [current.id, usage.period, seconds],
      );
      return true;
    });
  }
  /** One file read by a model. Charged like speech: before the work, not after. */
  async consumeFileRead(user: User, now = new Date()): Promise<boolean> {
    return this.withUser(user.id, async (current, manager) => {
      const usage = await this.summary(current, now);
      if (usage.fileReads >= usage.limits.fileReads) return false;
      await manager.query(
        `INSERT INTO usage_counters(user_id,period,file_reads) VALUES($1,$2,1)
    ON CONFLICT(user_id,period) DO UPDATE SET file_reads=usage_counters.file_reads+1`,
        [current.id, usage.period],
      );
      return true;
    });
  }
  async consumeCapture(user: User, now = new Date()): Promise<boolean> {
    return this.withUser(user.id, async (current, manager) => {
      const usage = await this.summary(current, now);
      if (!isProActive(current, now) && usage.captures >= FREE_CAPTURES)
        return false;
      await manager.query(
        `INSERT INTO usage_counters(user_id,period,captures) VALUES($1,$2,1)
    ON CONFLICT(user_id,period) DO UPDATE SET captures=usage_counters.captures+1`,
        [current.id, usage.period],
      );
      return true;
    });
  }
}
