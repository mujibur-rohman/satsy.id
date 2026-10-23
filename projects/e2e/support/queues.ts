import { Redis } from "ioredis"
import { REDIS_URL } from "./env.ts"

let client: Redis | null = null
const redis = () => (client ??= new Redis(REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 2 }))

export interface QueuedJob {
  id: string
  /** When BullMQ will run it. */
  runsAt: Date
  data: Record<string, unknown>
}

/** A job in a BullMQ queue of the test stack, or null when there is none. */
export async function queuedJob(queue: string, jobId: string): Promise<QueuedJob | null> {
  const hash = await redis().hgetall(`bull:${queue}:${jobId}`)
  if (!hash.timestamp) return null
  return {
    id: jobId,
    // timestamp + delay lands a few ms after the target (the delay is
    // measured just before the job is stored), so round to the second.
    runsAt: new Date(Math.round((Number(hash.timestamp) + Number(hash.delay ?? 0)) / 1000) * 1000),
    data: JSON.parse(hash.data ?? "{}"),
  }
}

/** The on-time delivery job of a reminder. */
export const reminderJob = (itemId: string) => queuedJob("reminders", `reminder-${itemId}`)
/** The heads-up job ("15 menit lagi…") of a reminder. */
export const leadJob = (itemId: string) => queuedJob("reminders", `lead-${itemId}`)
