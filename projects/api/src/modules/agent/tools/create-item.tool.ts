import { HttpException, Injectable, Logger } from '@nestjs/common';
import { translateApiMessage } from '../../../common/copy/api-errors.copy.js';
import { ITEM_KINDS } from '../../../database/entities/index.js';
import { ItemsService } from '../../items/items.service.js';
import { toOffsetIso } from '../local-time.js';
import { WEEKDAYS } from '../weekday-date.js';
import { eventStartQuestion, reminderTimeQuestion } from '../conversation-intent.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

/**
 * Actionable and scheduled records live in items. Notes live in memories and
 * are created with save_memory.
 *
 * It calls ItemsService, so the refusal of a reminder in
 * the past and the recurrence handling are the same rules the REST API
 * enforces. A tool that wrote to the table itself would be a second
 * implementation, and the second one falls behind.
 */
@Injectable()
export class CreateItemTool implements AgentTool {
  private readonly logger = new Logger(CreateItemTool.name);

  constructor(private readonly items: ItemsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'create_item',
    description:
      'Create a reminder, task, or event. For a note, use save_memory ' +
      'with kind note. Call this immediately when the user mentions something ' +
      'to remember or do; do not wait for confirmation.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: [
        'kind',
        'title',
        'body',
        'due_weekday',
        'due_at',
        'ends_at',
        'all_day',
        'recurrence',
        'recurrence_until',
        'lead_minutes',
        'priority',
        'tags',
      ],
      properties: {
        kind: { type: 'string', enum: ITEM_KINDS },
        title: {
          type: 'string',
          description: 'A concise, recognisable name for the activity. Keep the main activity and person here; move secondary details such as location, agenda, or instructions to body. Example: "lunch sama Budi di Sushi Tei" becomes title "Lunch dengan Budi" and body "Lokasi: Sushi Tei". A follow-up such as "10 AM" supplies the schedule, never the activity title; recover the activity from conversation history.',
        },
        body: { type: ['string', 'null'], description: 'Only useful details not already stated in title, such as location, agenda, instructions, or exact URLs. Never paraphrase or repeat the title here, and never repeat the date, weekday, or time already in due_at. Use null when no extra detail remains. Preserve these details when this call follows a date/time clarification.' },
        due_weekday: {
          type: ['string', 'null'],
          enum: [...WEEKDAYS, null],
          description:
            'The weekday the user named for this item’s own date, copied from their ' +
            'words, including an earlier message this one completes: "Sabtu besok" = ' +
            'saturday. Never derive it from due_at. Null when they gave no weekday ' +
            'for it, such as "besok" or "tanggal 5". A weekday about something else ' +
            'does not count: "besok beli kado buat acara Sabtu" = null.',
        },
        due_at: {
          type: ['string', 'null'],
          description:
            'ISO 8601 with the user timezone offset. Use Current time and the ' +
            'Calendar in the last message. For recurring items this is the event ' +
            'time; the date is adjusted to the first matching occurrence.',
        },
        ends_at: {
          type: ['string', 'null'],
          description:
            'Event end as ISO 8601 with the user timezone offset. If omitted by ' +
            'the user, use one hour after due_at. Null for non-events.',
        },
        all_day: {
          type: ['boolean', 'null'],
          description: 'True only for an all-day event; null for non-events.',
        },
        recurrence: {
          type: ['string', 'null'],
          description:
            'RFC 5545 RRULE when the user requests recurrence; otherwise null. ' +
            'daily = FREQ=DAILY; every Monday = FREQ=WEEKLY;BYDAY=MO; Monday ' +
            'and Thursday = FREQ=WEEKLY;BYDAY=MO,TH; weekdays = ' +
            'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR; every 25th = ' +
            'FREQ=MONTHLY;BYMONTHDAY=25; yearly = FREQ=YEARLY.',
        },
        recurrence_until: {
          type: ['string', 'null'],
          description:
            'Last allowed occurrence as ISO 8601 with the user timezone offset. ' +
            'Set only when the user gives an end such as “until month end”.',
        },
        lead_minutes: {
          type: ['integer', 'null'],
          minimum: 1,
          maximum: 10080,
          description:
            'Minutes before due time for an advance warning, in addition to the ' +
            'due message. Set when requested or when travel/preparation is ' +
            'clearly required, such as a meeting, gym session, pickup, or trip. ' +
            'Leave null for immediate actions such as taking medicine or paying a bill.',
        },
        priority: {
          type: ['integer', 'null'], minimum: 1, maximum: 4,
          description: 'Task priority: 1 for urgent/mendesak/penting banget/deadline hari ini, 2 for harus/jangan lupa, 3 for neutral, 4 for kalau sempat/someday.',
        },
        tags: { type: 'array', items: { type: 'string' } },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const kind = String(args.kind ?? 'task');
    const title = String(args.title ?? '').trim();
    const body = distinctBody(title, optionalString(args.body));
    const dueAt = optionalString(args.due_at);
    const endsAt = eventEnd(
      kind,
      dueAt,
      optionalString(args.ends_at),
      args.all_day === true,
    );

    if (!title) {
      return 'Gagal: judul item tidak boleh kosong.';
    }

    // A clarification supplies a field, not a new activity. Refuse this before
    // persistence so the model must recover the original request from history.
    if (/^(?:(?:jam|pukul|at)\s*)?\d{1,2}(?:[.:]\d{2})?(?:\s*(?:pagi|siang|sore|malam|malem|am|pm|a\.m\.|p\.m\.))?(?:\s+(?:ya|yah|aja|saja))?[.!]?$/i.test(title)) {
      return JSON.stringify({
        ok: false,
        code: 'activity_required',
        reason: context.user.locale === 'en-US'
          ? 'Nothing was saved. The title contains only a time. Recover the original activity, item kind, and URL from conversation history; use this reply only to fill the time. Ask for the day if the user has not specified one.'
          : 'Belum ada yang disimpan. Judul hanya berisi jam. Ambil kegiatan, jenis item, dan link dari permintaan awal di riwayat; jawaban ini hanya mengisi jam. Tanyakan harinya jika pengguna belum menentukan hari.',
      });
    }

    if (kind === 'reminder' && !dueAt) {
      return JSON.stringify({
        ok: false,
        code: 'reminder_time_required',
        reason: reminderTimeQuestion(context.user.locale),
      });
    }

    if (kind === 'event' && !dueAt) {
      return JSON.stringify({
        ok: false,
        code: 'event_start_required',
        reason: eventStartQuestion(context.user.locale),
      });
    }

    try {
      if (
        kind === 'event' &&
        dueAt &&
        endsAt &&
        !context.allowEventConflict
      ) {
        const conflicts = await this.items.findScheduleConflicts(
          context.user.id,
          new Date(dueAt),
          new Date(endsAt),
        );
        if (conflicts.length) {
          return JSON.stringify({
            ok: false,
            code: 'event_conflict_confirmation_required',
            reason: conflictQuestion(
              title,
              conflicts,
              context.user.locale,
              context.user.timezone,
            ),
            conflicts: conflicts.map((conflict) => ({
              id: conflict.id,
              title: conflict.title,
              due_at: toOffsetIso(conflict.dueAt!, context.user.timezone),
              ends_at: toOffsetIso(conflict.endsAt!, context.user.timezone),
            })),
          });
        }
      }

      const { item, created } = await this.items.createIdempotent(context.user, {
        kind: kind as (typeof ITEM_KINDS)[number],
        title,
        body,
        dueAt,
        endsAt,
        allDay: kind === 'event' && args.all_day === true,
        recurrence: optionalString(args.recurrence),
        recurrenceUntil: optionalString(args.recurrence_until),
        leadMinutes: optionalNumber(args.lead_minutes),
        priority: optionalNumber(args.priority),
        tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
        sourceMessageId: context.messageId,
      });
      const conflicts = await this.items.conflictsFor(context.user.id, item);

      return JSON.stringify({
        ok: true,
        deduplicated: !created,
        id: item.id,
        kind: item.kind,
        title: item.title,
        body: item.body,
        // What was stored, not what was asked for. The two differ whenever a
        // rule moves the first occurrence, and the confirmation has to say so.
        due_at: item.dueAt
          ? toOffsetIso(item.dueAt, context.user.timezone)
          : null,
        ends_at: item.endsAt
          ? toOffsetIso(item.endsAt, context.user.timezone)
          : null,
        all_day: item.allDay,
        recurrence: item.recurrence,
        recurrence_until: item.recurrenceUntil
          ? toOffsetIso(item.recurrenceUntil, context.user.timezone)
          : null,
        lead_minutes: item.leadMinutes,
        priority: item.priority,
        tags: item.tags,
        conflicts: conflicts.map((conflict) => ({
          id: conflict.id,
          title: conflict.title,
          due_at: toOffsetIso(conflict.dueAt!, context.user.timezone),
          ends_at: toOffsetIso(conflict.endsAt!, context.user.timezone),
          all_day: conflict.allDay,
        })),
      });
    } catch (error) {
      // A validation refusal, such as a time already past, arrives here. The
      // model needs to be told what went wrong so it can pass it on in its own
      // words, which is why this is an output and not a throw.
      if (error instanceof HttpException) {
        return JSON.stringify({
          ok: false,
          reason: translateApiMessage(describe(error), context.user.locale),
        });
      }

      this.logger.error(
        `create_item failed for user ${context.user.id}`,
        error,
      );

      return JSON.stringify({
        ok: false,
        reason: 'Terjadi gangguan teknis saat menyimpan.',
      });
    }
  }
}

/**
 * `"none"` is how `update_item` spells "drop this", and models carry the
 * convention across to `create_item`, where it means nothing. Treating it as
 * absent is cheaper than letting it travel as a date.
 */
function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 && value !== 'none'
    ? value
    : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined;
}

/** Drops a note that is only a lightly reworded copy of the title. */
function distinctBody(
  title: string,
  body: string | undefined,
): string | undefined {
  if (!body) return undefined;
  const canonical = (value: string) => value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('id-ID')
    .replace(/\b(?:sama|bersama|with)\b/gu, 'dengan')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
  return canonical(title) === canonical(body) ? undefined : body;
}

function conflictQuestion(
  title: string,
  conflicts: { title: string; dueAt: Date | null; endsAt: Date | null }[],
  locale: string | undefined,
  timezone: string,
): string {
  const english = locale?.toLowerCase().startsWith('en');
  const clock = (value: Date | null) => value?.toLocaleTimeString(
    english ? 'en-US' : 'id-ID',
    { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: english },
  ) ?? '?';
  const first = conflicts[0];
  const more = conflicts.length > 1
    ? english ? ` and ${conflicts.length - 1} other event(s)` : ` dan ${conflicts.length - 1} acara lain`
    : '';
  return english
    ? `“${title}” overlaps “${first.title}” (${clock(first.dueAt)}–${clock(first.endsAt)})${more}. Create it anyway?`
    : `“${title}” bentrok dengan “${first.title}” (${clock(first.dueAt)}–${clock(first.endsAt)})${more}. Tetap buat acaranya?`;
}

function eventEnd(
  kind: string,
  dueAt: string | undefined,
  endsAt: string | undefined,
  allDay: boolean,
): string | undefined {
  if (kind !== 'event' || endsAt || !dueAt) return endsAt;
  const startsAt = new Date(dueAt);
  if (Number.isNaN(startsAt.getTime())) return undefined;
  const duration = allDay ? 24 * 60 * 60 * 1000 : 60 * 60 * 1000;
  return new Date(startsAt.getTime() + duration).toISOString();
}

function describe(error: HttpException): string {
  const body = error.getResponse();

  if (typeof body === 'string') {
    return body;
  }

  const message = (body as { message?: string | string[] }).message;

  return Array.isArray(message)
    ? message.join('; ')
    : (message ?? error.message);
}
