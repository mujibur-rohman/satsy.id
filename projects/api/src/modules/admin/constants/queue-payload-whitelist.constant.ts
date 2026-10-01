/**
 * Which job payload keys may leave the API, per queue.
 *
 * Everything not listed is dropped. An allow-list rather than a deny-list
 * because the payloads that hurt are the ones nobody remembered to exclude:
 * `agent` carries the text a person typed and `ingest` carries a filename,
 * and both would arrive on an admin screen the day a field is added.
 */
export const QUEUE_PAYLOAD_WHITELIST: Record<string, readonly string[]> = {
  reminders: ['userId', 'itemId', 'kind', 'dueAt', 'leadMinutes', 'channel'],
  agent: ['userId', 'messageId', 'channel', 'turnId'],
  ingest: ['userId', 'attachmentId', 'messageId', 'mimeType', 'sizeBytes'],
  'waha-inbox': ['userId', 'channel', 'event'],
  'calendar-sync': ['userId', 'connectionId', 'reason'],
  mail: ['userId', 'template', 'tag'],
  groups: ['itemId', 'userId', 'channel'],
};

export function filterJobPayload(
  queue: string,
  data: unknown,
): Record<string, unknown> {
  const allowed = QUEUE_PAYLOAD_WHITELIST[queue] ?? [];

  if (!data || typeof data !== 'object') return {};

  const source = data as Record<string, unknown>;

  return Object.fromEntries(
    allowed
      .filter((key) => source[key] !== undefined)
      .map((key) => [key, source[key]]),
  );
}
