export const CALENDAR_SYNC_JOB = 'calendar.sync';
export const CALENDAR_RENEW_WATCH_JOB = 'calendar.renew-watch';
export const CALENDAR_FALLBACK_JOB = 'calendar.fallback';

export interface CalendarConnectionJob {
  userId: string;
}

export const calendarSyncJobId = (userId: string) => `calendar-sync-${userId}`;
export const calendarRenewJobId = (userId: string) =>
  `calendar-renew-${userId}`;
