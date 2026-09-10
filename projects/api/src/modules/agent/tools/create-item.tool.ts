import { HttpException, Injectable, Logger } from '@nestjs/common';
import { translateApiMessage } from '../../../common/copy/api-errors.copy.js';
import { ITEM_KINDS } from '../../../database/entities/index.js';
import { ItemsService } from '../../items/items.service.js';
import { toOffsetIso } from '../local-time.js';
import { reminderTimeQuestion } from '../conversation-intent.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

/**
 * Actionable and scheduled records live in items. Notes live in memories and
 * are created with save_memory.
 *
 * It calls ItemsService, so the free-plan quota, the refusal of a reminder in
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
      'Create a reminder, task, event, or contact. For a note, use save_memory ' +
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
        'contact_email',
        'contact_phone',
        'contact_company',
        'target_contact_id',
        'target_label',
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
          description: 'Concise and faithful to the user’s wording',
        },
        body: { type: ['string', 'null'] },
        contact_email: {
          type: ['string', 'null'],
          description: 'Email when kind is contact; otherwise null',
        },
        contact_phone: {
          type: ['string', 'null'],
          description: 'Phone number when kind is contact; otherwise null',
        },
        contact_company: {
          type: ['string', 'null'],
          description: 'Contact company or organization; otherwise null',
        },
        target_contact_id: {
          type: ['string', 'null'],
          description:
            'Id from search_items when a reminder concerns a contact; otherwise null',
        },
        target_label: {
          type: ['string', 'null'],
          description: 'Related contact name, or null when absent',
        },
        due_at: {
          type: ['string', 'null'],
          description:
            'ISO 8601 with the user timezone offset. Calculate it from Current ' +
            'time in the last message. For recurring items this is the event ' +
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
        priority: { type: ['integer', 'null'], minimum: 1, maximum: 4 },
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

    if (kind === 'reminder' && !dueAt) {
      return JSON.stringify({
        ok: false,
        code: 'reminder_time_required',
        reason: reminderTimeQuestion(context.user.locale),
      });
    }

    try {
      const item = await this.items.create(context.user, {
        kind: kind as (typeof ITEM_KINDS)[number],
        title,
        body: optionalString(args.body),
        contactEmail: optionalString(args.contact_email),
        contactPhone: optionalString(args.contact_phone),
        contactCompany: optionalString(args.contact_company),
        targetContactId: optionalString(args.target_contact_id),
        targetLabel: optionalString(args.target_label),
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
        id: item.id,
        kind: item.kind,
        title: item.title,
        contact_email: item.contactEmail,
        contact_phone: item.contactPhone,
        contact_company: item.contactCompany,
        target_contact_id: item.targetContactId,
        target_label: item.targetLabel,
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
        conflicts: conflicts.map((conflict) => ({
          id: conflict.id,
          title: conflict.title,
          due_at: toOffsetIso(conflict.dueAt!, context.user.timezone),
          ends_at: toOffsetIso(conflict.endsAt!, context.user.timezone),
          all_day: conflict.allDay,
        })),
      });
    } catch (error) {
      // The quota refusal and the past-due refusal both arrive here. The model
      // needs to be told what went wrong so it can pass it on in its own
      // words, which is why this is an output and not a throw.
      if (error instanceof HttpException) {
        return JSON.stringify({
          ok: false,
          // A quota refusal must not depend on the model interpreting prose
          // correctly. AgentService uses this stable code to return the
          // refusal verbatim instead of allowing a false success claim.
          ...(error.getStatus() === 403 ? { code: 'quota_exceeded' } : {}),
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
