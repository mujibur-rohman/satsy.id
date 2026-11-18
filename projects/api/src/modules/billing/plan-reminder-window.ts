import type { DataSource } from 'typeorm';
import {
  Subscription,
  User,
  tierOfBillingPlan,
  type UserPlan,
} from '../../database/entities/index.js';

export type PlanReminderStage = 'first' | 'expiry-day';
export interface PlanReminderJob {
  userId: string;
  expiresAt: string;
  tier: Exclude<UserPlan, 'free'>;
  stage: PlanReminderStage;
}

/** Calendar days in the account timezone, including DST and midnight expiry. */
export function reminderStage(
  expiresAt: Date,
  now: Date,
  timezone: string,
): PlanReminderStage | null {
  const day = (date: Date) => {
    let value: string;
    try {
      value = new Intl.DateTimeFormat('en-CA', {
        timeZone: timezone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).format(date);
    } catch {
      value = date.toISOString().slice(0, 10);
    }
    return Date.parse(value + 'T00:00:00Z');
  };
  const days = Math.round((day(expiresAt) - day(now)) / 86_400_000);
  return days === 3 ? 'first' : days === 0 ? 'expiry-day' : null;
}

export function reminderKey(data: PlanReminderJob): string {
  return `plan-expiring:${data.userId}:${Date.parse(data.expiresAt)}:${data.stage}`;
}

export function matchesCurrentPlan(user: User, data: PlanReminderJob): boolean {
  return (
    !user.deletedAt &&
    user.accountKind !== 'group' &&
    user.plan === data.tier &&
    user.planExpiresAt?.toISOString() === data.expiresAt
  );
}

/** Recheck at delivery time: renewal/deletion must invalidate queued notices. */
export async function currentReminderUser(
  source: DataSource,
  data: PlanReminderJob,
  now = new Date(),
): Promise<User | null> {
  const user = await source.getRepository(User).findOneBy({ id: data.userId });
  if (!user || user.deletedAt || user.accountKind === 'group') return null;
  if (!matchesCurrentPlan(user, data)) {
    if (user.plan !== 'free' || Date.parse(data.expiresAt) > now.getTime())
      return null;
    const subscription = await source
      .getRepository(Subscription)
      .findOneBy({ userId: user.id });
    if (
      subscription?.currentPeriodEnd.toISOString() !== data.expiresAt ||
      tierOfBillingPlan(subscription.plan) !== data.tier
    )
      return null;
  }
  return reminderStage(new Date(data.expiresAt), now, user.timezone) ===
    data.stage
    ? user
    : null;
}
