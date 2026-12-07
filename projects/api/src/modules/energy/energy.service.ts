import { Injectable } from '@nestjs/common';
import { DataSource, type EntityManager } from 'typeorm';
import { EnergyUsage, type User } from '../../database/entities/index.js';
import { transactionManager } from '../../database/transaction-context.js';
import { PLAN_LIMITS, planTier, type PlanTier } from '../users/plan.js';
import { PlanAccountService } from './plan-account.service.js';

/**
 * Below this share of the month's allowance, the reply that crosses it says
 * so — once. Ten percent is 10 on Small, 30 on Pro and 100 on Max: late enough
 * not to nag, early enough to still be a warning rather than an obituary.
 */
const LOW_ENERGY_SHARE = 0.1;

type EnergyUser = Pick<
  User,
  'id' | 'plan' | 'planExpiresAt' | 'timezone' | 'energyAnchorAt'
> &
  Partial<Pick<User, 'planCanceledAt'>>;

export interface EnergySummary {
  tier: PlanTier;
  /** The day the current cycle began, in the user's timezone. */
  period: string;
  /** The date energy is full again, in the user's timezone. */
  refillsOn: string;
  limit: number;
  purchased: number;
  spent: number;
  remaining: number;
}

export type EnergySpend =
  | { allowed: false; tier: PlanTier; limit: number; refillsOn: string }
  | {
      allowed: true;
      tier: PlanTier;
      limit: number;
      remaining: number;
      refillsOn: string;
      /** Set on exactly the spend that crossed a line worth mentioning. */
      notice: 'low' | 'last' | null;
    };

/**
 * The current cycle and the next refill, **in the user's own timezone**.
 *
 * Energy belongs to the cycle the plan is billed on, not to the calendar: it
 * refills on the day of the month the plan's period started (`energyAnchorAt`),
 * and on Free that day is the day the account was made. Someone who pays on
 * the 20th gets a full tank on the 20th of every month, which is also what
 * makes paying again feel like what it is — a refill.
 *
 * A day that a month does not have falls back to that month's last day: an
 * anchor on the 31st refills on 28 February and is back on the 31st in March.
 */
export function energyCycle(
  user: Pick<User, 'timezone' | 'energyAnchorAt'>,
  now = new Date(),
): { period: string; refillsOn: string } {
  const today = localDate(now, user.timezone);
  const anchor = localDate(user.energyAnchorAt, user.timezone);
  const start = onOrBefore(today, anchor.day);

  return {
    period: iso(start),
    refillsOn: iso(monthsOn(start, 1, anchor.day)),
  };
}

interface LocalDate {
  year: number;
  month: number;
  day: number;
}

/**
 * The calendar date a moment falls on where the user lives.
 *
 * `en-CA` is not decoration: it is the one widely available locale whose short
 * date format is already `YYYY-MM-DD`, which is what Postgres wants.
 */
function localDate(at: Date, timezone: string): LocalDate {
  let local: string;

  try {
    local = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(at);
  } catch {
    // An unknown timezone must not stop someone from using the product; it
    // only means their cycle turns over at UTC midnight until they fix it.
    local = at.toISOString().slice(0, 10);
  }

  return {
    year: Number(local.slice(0, 4)),
    month: Number(local.slice(5, 7)),
    day: Number(local.slice(8, 10)),
  };
}

/** The most recent anchor day on or before `today`. */
function onOrBefore(today: LocalDate, anchorDay: number): LocalDate {
  const thisMonth = monthsOn(today, 0, anchorDay);

  return thisMonth.day <= today.day
    ? thisMonth
    : monthsOn(today, -1, anchorDay);
}

/** `offset` months from a date, landing on `anchorDay` clamped to that month. */
function monthsOn(
  from: LocalDate,
  offset: number,
  anchorDay: number,
): LocalDate {
  const month = from.month - 1 + offset;
  const year = from.year + Math.floor(month / 12);
  const normalized = ((month % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(year, normalized + 1, 0)).getUTCDate();

  return {
    year,
    month: normalized + 1,
    day: Math.min(anchorDay, lastDay),
  };
}

function iso({ year, month, day }: LocalDate): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Whether two moments fall on the same calendar day where the user lives. */
export function sameLocalDay(a: Date, b: Date, timezone: string): boolean {
  return iso(localDate(a, timezone)) === iso(localDate(b, timezone));
}

/** The low-energy line for an allowance: never below one. */
export function lowEnergyThreshold(limit: number): number {
  return Math.max(1, Math.ceil(limit * LOW_ENERGY_SHARE));
}

/**
 * Energy: the one thing a plan meters (F11 §2).
 *
 * One unit is one piece of AI work the user asked for — a message answered, a
 * voice note heard and answered, a file read and answered. Never the reminder
 * that fires later, never a button press, never something done by hand in the
 * dashboard: none of those ask a model anything.
 */
@Injectable()
export class EnergyService {
  constructor(
    private readonly source: DataSource,
    private readonly accounts: PlanAccountService,
  ) {}

  async summary(user: EnergyUser, now = new Date()): Promise<EnergySummary> {
    const manager = transactionManager() ?? this.source.manager;
    const { period, refillsOn } = energyCycle(user, now);
    const row = await manager
      .getRepository(EnergyUsage)
      .findOneBy({ userId: user.id, period });
    const tier = planTier(user, now);
    const purchased = row?.purchased ?? 0;
    const limit = PLAN_LIMITS[tier].energyPerMonth + purchased;
    const spent = row?.spent ?? 0;

    return {
      tier,
      period,
      refillsOn,
      limit,
      purchased,
      spent,
      remaining: Math.max(0, limit - spent),
    };
  }

  /**
   * Whether there is anything left to spend, without spending it.
   *
   * For work that happens ahead of the turn that pays for it: a voice note is
   * heard before the reply exists, and hearing it for an account that cannot
   * be answered would be paying for nothing.
   */
  async hasEnergy(user: EnergyUser, now = new Date()): Promise<boolean> {
    return (await this.summary(user, now)).remaining > 0;
  }

  /**
   * Starts the energy cycle a new paid period belongs to, at zero.
   *
   * Call in the same transaction that writes the period, with the period's own
   * start date as the anchor. Usually the new cycle has its own key and there
   * is nothing to clear; the exception is paying on the same day the old cycle
   * began — a Free account made this morning that subscribes this afternoon —
   * where both share one row, and what was spent before paying would otherwise
   * count against what was just bought.
   */
  async startCycle(
    manager: EntityManager,
    user: Pick<User, 'id' | 'timezone'>,
    anchorAt: Date,
  ): Promise<void> {
    const { period } = energyCycle(
      { timezone: user.timezone, energyAnchorAt: anchorAt },
      anchorAt,
    );

    await manager
      .getRepository(EnergyUsage)
      .delete({ userId: user.id, period });
  }

  /**
   * Whether this "out of energy" reply is the first of the user's local day,
   * and claims the day if it is (SAT-1, SAT-Q15).
   *
   * The first refusal of a day says everything: what was sent, when energy
   * comes back, how to get more. Repeating that paragraph on every message
   * reads like being scolded (F02 §4), so later refusals that day are one
   * line. Call inside the turn's transaction, so a turn that fails leaves the
   * day unclaimed. The update only lands while the stored value is still the
   * one read, so two turns racing for the same day cannot both win.
   */
  async claimEmptyNotice(
    user: Pick<User, 'id' | 'timezone' | 'energyEmptyToldAt'>,
    now = new Date(),
  ): Promise<boolean> {
    const told = user.energyEmptyToldAt;

    if (told && sameLocalDay(told, now, user.timezone)) return false;

    const manager = transactionManager() ?? this.source.manager;
    // TypeORM hands back `[rows, affectedCount]` for an UPDATE ... RETURNING.
    const [rows] = await manager.query<[{ id: string }[], number]>(
      `UPDATE users SET energy_empty_told_at = $2
        WHERE id = $1 AND energy_empty_told_at IS NOT DISTINCT FROM $3::timestamptz
      RETURNING id`,
      [user.id, now, told],
    );

    return rows.length > 0;
  }

  /**
   * Spends one unit. Call inside the same transaction as the persisted reply,
   * so a turn that fails and rolls back costs nothing.
   */
  async spend(user: Pick<User, 'id'>, now = new Date()): Promise<EnergySpend> {
    return this.accounts.withUser(user.id, async (current, manager) => {
      const energy = await this.summary(current, now);

      if (energy.remaining <= 0) {
        return {
          allowed: false,
          tier: energy.tier,
          limit: energy.limit,
          refillsOn: energy.refillsOn,
        };
      }

      await manager.query(
        `INSERT INTO energy_usage(user_id, period, spent) VALUES($1, $2, 1)
         ON CONFLICT(user_id, period) DO UPDATE SET spent = energy_usage.spent + 1`,
        [current.id, energy.period],
      );

      const remaining = energy.remaining - 1;

      return {
        allowed: true,
        tier: energy.tier,
        limit: energy.limit,
        remaining,
        refillsOn: energy.refillsOn,
        notice:
          remaining === 0
            ? 'last'
            : remaining === lowEnergyThreshold(energy.limit)
              ? 'low'
              : null,
      };
    });
  }
}
