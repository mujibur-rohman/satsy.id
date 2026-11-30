import { HttpException, Injectable, Logger } from '@nestjs/common';
import {
  ITEM_KINDS,
  ITEM_STATUSES,
  type Item,
  type ItemKind,
} from '../../../database/entities/index.js';
import { ItemsService } from '../../items/items.service.js';
import { toOffsetIso } from '../local-time.js';
import { WEEKDAYS } from '../weekday-date.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

/** Fetch more than the default seven-item display so an explicit "semua"
 * request can be answered without another round trip for ordinary lists.
 * Larger collections expose a cursor and can be continued by the model.
 */
const TOOL_PAGE_SIZE = 20;
const RELAXED_RESULTS_PER_TERM = 21;

/**
 * Words that describe the chat operation or schedule rather than the item's
 * title. Models occasionally send the whole sentence back to search_items;
 * removing these lets "jemput adik di bandara besok jam 8" still find the
 * stored title "Jemput adik di bandara".
 */
const ITEM_SEARCH_FILLER = new Set([
  'aku',
  'anda',
  'besok',
  'buat',
  'cari',
  'di',
  'ingatkan',
  'ini',
  'itu',
  'jam',
  'jadi',
  'kamu',
  'kemarin',
  'lusa',
  'malam',
  'nanti',
  'pagi',
  'pengingat',
  'reminder',
  'saya',
  'siang',
  'sore',
  'tadi',
  'the',
  'tolong',
  'ubah',
  'update',
  'yang',
]);

/** The shape every item tool hands back, small enough not to bloat the prompt. */
function describeItem(item: Item, timezone: string): Record<string, unknown> {
  return {
    id: item.id,
    kind: item.kind,
    status: item.status,
    title: item.title,
    body: item.body,
    due_at: item.dueAt ? toOffsetIso(item.dueAt, timezone) : null,
    ends_at: item.endsAt ? toOffsetIso(item.endsAt, timezone) : null,
    all_day: item.allDay,
    recurrence: item.recurrence,
    recurrence_until: item.recurrenceUntil
      ? toOffsetIso(item.recurrenceUntil, timezone)
      : null,
    snoozed_until: item.snoozedUntil ? toOffsetIso(item.snoozedUntil, timezone) : null,
    lead_minutes: item.leadMinutes,
    priority: item.priority,
    tags: item.tags,
    display_state: displayState(item),
    board_column:
      item.kind === 'task'
        ? (
            {
              active: 'belum_dimulai',
              in_progress: 'dikerjakan',
              done: 'selesai',
            } as Record<string, string>
          )[item.status]
        : undefined,
    /** How long a task has sat untouched — F04 §4.2 wants the number, not a phrase. */
    stale_days: item.kind === 'task' ? daysSince(item.updatedAt) : undefined,
  };
}

function displayState(item: Item): string {
  if (item.status === 'done') return 'selesai';
  if (item.status === 'snoozed') return 'ditunda';
  if (item.kind === 'reminder') {
    return item.notifiedAt
      ? 'sudah_dikirim_belum_diselesaikan'
      : 'terjadwal_belum_dikirim';
  }
  if (item.kind === 'task') {
    return item.status === 'in_progress' ? 'dikerjakan' : 'belum_dimulai';
  }
  return 'tersimpan';
}

function pageOffset(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : 0;
}

function nextOffset(
  offset: number,
  shown: number,
  total: number,
): number | null {
  if (shown === 0) return null;
  const next = offset + shown;
  return next < total ? next : null;
}

function daysSince(date: Date): number {
  return Math.floor((Date.now() - date.getTime()) / (24 * 60 * 60 * 1000));
}

function failure(error: unknown, logger: Logger, what: string): string {
  if (error instanceof HttpException) {
    const body = error.getResponse();
    const message =
      typeof body === 'string'
        ? body
        : ((body as { message?: string | string[] }).message ?? error.message);

    return JSON.stringify({
      ok: false,
      reason: Array.isArray(message) ? message.join('; ') : message,
    });
  }

  logger.error(`${what} failed`, error);

  return JSON.stringify({ ok: false, reason: 'Terjadi gangguan teknis.' });
}

const ID_PARAM = {
  type: 'string',
  description: 'Item id returned by search_items or get_agenda.',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Models invent ids — "1" for the first item they listed, most often. Postgres
 * answers an id of the wrong shape with a syntax error, and inside the turn's
 * transaction that error takes every later statement down with it, including
 * the one that saves the reply. Refusing here keeps the failure inside the
 * tool, where the model can read it and go look the id up.
 */
function itemId(args: Record<string, unknown>): string | null {
  const id = typeof args.id === 'string' ? args.id : '';

  return UUID.test(id) ? id : null;
}

function requestedTags(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Map(value
    .filter((tag): tag is string => typeof tag === 'string')
    .map((tag) => tag.trim())
    .filter(Boolean)
    .map((tag) => [tag.toLocaleLowerCase('id-ID'), tag])).values()];
}

function changedTags(
  existing: string[],
  additions: string[],
  removals: string[],
): string[] {
  const removed = new Set(removals.map((tag) => tag.toLocaleLowerCase('id-ID')));
  const result = new Map(existing
    .filter((tag) => !removed.has(tag.toLocaleLowerCase('id-ID')))
    .map((tag) => [tag.toLocaleLowerCase('id-ID'), tag]));
  for (const tag of additions) {
    const key = tag.toLocaleLowerCase('id-ID');
    if (!result.has(key)) result.set(key, tag);
  }
  return [...result.values()];
}

const UNKNOWN_ID = JSON.stringify({
  ok: false,
  reason: 'Itu bukan id item. Cari dulu itemnya pakai search_items.',
});

/**
 * Finding an item is its own step, and it is what makes "proposal klien A udah
 * kelar" work: the model searches, sees exactly what matched, and only then
 * acts. F04 §5 requires that two matches produce a question rather than two
 * completions, and that is only possible if the search result is visible.
 */
@Injectable()
export class SearchItemsTool implements AgentTool {
  private readonly logger = new Logger(SearchItemsTool.name);

  constructor(private readonly items: ItemsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'search_items',
    description:
      'Search the user’s items. Use this before completing, snoozing, changing, ' +
      'or deleting an item identified in words so the exact item is known. ' +
      'Also use it to list reminders, tasks, or events. Prefer only ' +
      'Set kind to the exact requested type for an entity-specific list; ' +
      'for example, a task list must use kind task and contain no reminders. ' +
      'title or body/detail words; extra action and schedule words are tolerated. Results include ' +
      'the stored body, including meeting links and other details; use it when the ' +
      'user asks for those details. Use due_after and due_before whenever the user ' +
      'names a date or relative day, so similarly named meetings are distinguished. ' +
      'When unsure whether a meeting was stored as a reminder or event, use kind ' +
      'null; a missed reminder/event search checks both.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: [
        'query',
        'kind',
        'status',
        'due_after',
        'due_before',
        'offset',
      ],
      properties: {
        query: {
          type: ['string', 'null'],
          description:
            'Full or partial title, description, place, participant, or other body detail to search for',
        },
        kind: { type: ['string', 'null'], enum: [...ITEM_KINDS, null] },
        status: {
          type: ['string', 'null'],
          enum: [...ITEM_STATUSES, null],
          description:
            'Current stored status filter. Use null for status changes so all open states ' +
            '(active, in_progress, and snoozed) are searched; never use the requested destination status here. ' +
            'To reopen a completed task, use done. A named task search with null also includes matching done tasks, ' +
            'so choose the done result when moving it back to Todo and do not create a replacement.',
        },
        due_after: {
          type: ['string', 'null'],
          description:
            'Inclusive start of the requested local date/range as ISO 8601 with timezone offset',
        },
        due_before: {
          type: ['string', 'null'],
          description:
            'Inclusive end of the requested local date/range as ISO 8601 with timezone offset',
        },
        offset: {
          type: ['integer', 'null'],
          minimum: 0,
          description:
            'Start with 0. If the user explicitly asks for all items and next_offset is not null, call again using next_offset.',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    try {
      const query = typeof args.query === 'string' ? args.query.trim() : '';
      const offset = pageOffset(args.offset);
      const filters = {
        kind: typeof args.kind === 'string' ? [args.kind as never] : undefined,
        status:
          typeof args.status === 'string' ? [args.status as never] : undefined,
        dueAfter:
          typeof args.due_after === 'string' ? args.due_after : undefined,
        dueBefore:
          typeof args.due_before === 'string' ? args.due_before : undefined,
        limit: TOOL_PAGE_SIZE,
        offset,
      };
      let [items, total] = await this.items.list(context.user.id, {
        ...filters,
        q: query || undefined,
      });

      if (query && total === 0) {
        [items, total] = await this.relaxedSearch(
          context.user.id,
          query,
          filters,
        );
      }

      // A named task may be reopened after completion. Include matching done
      // work even when an open namesake exists, so the model can select the
      // done row instead of changing the already-open task or making a duplicate.
      if (
        query &&
        filters.status === undefined &&
        filters.kind?.length === 1 &&
        filters.kind[0] === 'task'
      ) {
        const completedFilters = { ...filters, status: ['done'] as never[] };
        let [completedItems, completedTotal] = await this.items.list(context.user.id, {
          ...completedFilters,
          q: query,
        });
        if (completedTotal === 0) {
          [completedItems, completedTotal] = await this.relaxedSearch(
            context.user.id,
            query,
            completedFilters,
          );
        }
        items = [...new Map([...items, ...completedItems].map((item) => [item.id, item])).values()];
        total += completedTotal;
      }

      // People say "meeting" whether they saved a point-in-time reminder or
      // a calendar event. If that distinction was guessed wrong, search both
      // scheduled kinds before claiming their data does not exist.
      if (
        query &&
        total === 0 &&
        filters.kind?.length === 1 &&
        ['reminder', 'event'].includes(filters.kind[0])
      ) {
        const scheduledFilters = {
          ...filters,
          kind: ['reminder', 'event'] as ItemKind[],
        };
        [items, total] = await this.items.list(context.user.id, {
          ...scheduledFilters,
          q: query,
        });
        if (total === 0) {
          [items, total] = await this.relaxedSearch(
            context.user.id,
            query,
            scheduledFilters,
          );
        }
      }

      // A model may over-constrain a plain "when is X?" lookup to the current
      // year. Before saying the item does not exist, retry the same title/body
      // query without that inferred date range.
      if (
        query &&
        total === 0 &&
        (filters.dueAfter || filters.dueBefore)
      ) {
        const broadFilters = {
          ...filters,
          dueAfter: undefined,
          dueBefore: undefined,
        };
        [items, total] = await this.items.list(context.user.id, {
          ...broadFilters,
          q: query,
        });
        if (total === 0) {
          [items, total] = await this.relaxedSearch(
            context.user.id,
            query,
            broadFilters,
          );
        }
      }

      const next = nextOffset(offset, items.length, total);
      return JSON.stringify({
        ok: true,
        offset,
        shown: items.length,
        total,
        truncated: next !== null,
        next_offset: next,
        items: items.map((item) => describeItem(item, context.user.timezone)),
      });
    } catch (error) {
      return failure(error, this.logger, 'search_items');
    }
  }

  /**
   * Retry a missed literal substring search using meaningful words, then keep
   * only the strongest matches. Returning tied matches is intentional: the
   * agent must ask the user to choose rather than silently changing both.
   */
  private async relaxedSearch(
    userId: string,
    query: string,
    filters: {
      kind: ItemKind[] | undefined;
      status: never[] | undefined;
      dueAfter: string | undefined;
      dueBefore: string | undefined;
      limit: number;
      offset: number;
    },
  ): Promise<[Item[], number]> {
    const terms = itemSearchTerms(query);
    if (terms.length === 0) return [[], 0];

    const candidates = new Map<string, Item>();
    for (const term of terms) {
      const [matches] = await this.items.list(userId, {
        ...filters,
        q: term,
        limit: RELAXED_RESULTS_PER_TERM,
        offset: 0,
      });
      for (const item of matches) candidates.set(item.id, item);
    }

    const scored = [...candidates.values()].map((item) => ({
      item,
      score: terms.filter((term) => searchableItemText(item).includes(term))
        .length,
    }));
    const strongest = Math.max(0, ...scored.map(({ score }) => score));
    const matches = scored
      .filter(({ score }) => score === strongest && score > 0)
      .sort(
        (left, right) =>
          right.score - left.score ||
          right.item.createdAt.getTime() - left.item.createdAt.getTime(),
      )
      .map(({ item }) => item);

    const offset = filters.offset;
    return [matches.slice(offset, offset + TOOL_PAGE_SIZE), matches.length];
  }
}

function itemSearchTerms(query: string): string[] {
  const words = normaliseSearchText(query).match(/[\p{L}\p{N}]+/gu) ?? [];
  const withAliases = words.flatMap((word) =>
    word === 'credit' || word === 'kredit' ? ['credit', 'kredit'] : [word]);

  return [
    ...new Set(
      withAliases.filter(
        (word) =>
          word.length > 1 &&
          !/^\d+$/.test(word) &&
          !ITEM_SEARCH_FILLER.has(word),
      ),
    ),
  ].slice(0, 8);
}

function searchableItemText(item: Item): string {
  return normaliseSearchText(`${item.title} ${item.body ?? ''}`);
}

function normaliseSearchText(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLocaleLowerCase('id-ID')
    .replace(/\bcredit\b/g, 'kredit');
}

/** Split from update_item because it is by far the most used (04 §5). */
@Injectable()
export class CompleteItemTool implements AgentTool {
  private readonly logger = new Logger(CompleteItemTool.name);

  constructor(private readonly items: ItemsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'complete_item',
    description:
      'Complete one item. If multiple items match the user’s wording, do not ' +
      'guess; ask the user to choose one.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: ID_PARAM },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const id = itemId(args);

    if (!id) return UNKNOWN_ID;

    try {
      const item = await this.items.complete(context.user, id);

      return JSON.stringify({
        ok: true,
        ...describeItem(item, context.user.timezone),
      });
    } catch (error) {
      return failure(error, this.logger, 'complete_item');
    }
  }
}

/** F03 §4.2: the same row comes back later; snoozing never creates a second item. */
@Injectable()
export class SnoozeItemTool implements AgentTool {
  private readonly logger = new Logger(SnoozeItemTool.name);

  constructor(private readonly items: ItemsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'snooze_item',
    description:
      'Snooze one reminder. Use minutes for a relative delay or until for a ' +
      'specific time.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'minutes', 'until'],
      properties: {
        id: ID_PARAM,
        minutes: { type: ['integer', 'null'], minimum: 1 },
        until: {
          type: ['string', 'null'],
          description: 'ISO 8601 with the user timezone offset',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const id = itemId(args);

    if (!id) return UNKNOWN_ID;

    // `until` wins when both arrive: an explicit time is what the user said,
    // while a duration is the model's reading of it.
    const until =
      typeof args.until === 'string' && args.until
        ? new Date(args.until)
        : typeof args.minutes === 'number'
          ? new Date(context.now.getTime() + args.minutes * 60_000)
          : null;

    if (!until || Number.isNaN(until.getTime())) {
      return JSON.stringify({
        ok: false,
        reason: 'Butuh minutes atau until yang valid.',
      });
    }

    try {
      const item = await this.items.snooze(context.user, id, {
        until: until.toISOString(),
      });

      return JSON.stringify({
        ok: true,
        ...describeItem(item, context.user.timezone),
      });
    } catch (error) {
      return failure(error, this.logger, 'snooze_item');
    }
  }
}

@Injectable()
export class UpdateItemTool implements AgentTool {
  private readonly logger = new Logger(UpdateItemTool.name);

  constructor(private readonly items: ItemsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'update_item',
    description:
      'Change an existing item’s title, body, time, recurrence, priority, tags, type, ' +
      'or Kanban status. Set only changed fields. Use due_at "none" to remove a deadline. ' +
      'Use complete_item to finish it.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: [
        'id',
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
        'add_tags',
        'remove_tags',
        'kind',
        'status',
        'shift_minutes',
        'new_time',
      ],
      properties: {
        id: ID_PARAM,
        shift_minutes: {
          type: ['integer', 'null'],
          minimum: -525600,
          maximum: 525600,
          description:
            'Move the stored deadline/start (and event end) by this many minutes, e.g. ' +
            '"mundurin 2 hari" = 2880, "majuin 1 jam" = -60. The server reads the stored ' +
            'time and adds it; leave due_at null when using this. null means no shift.',
        },
        new_time: {
          type: ['string', 'null'],
          description:
            'New clock time "HH:MM" (24-hour, user timezone) when ONLY the time changes, ' +
            'e.g. "pindah ke jam 5" for an afternoon meeting = "17:00". The server keeps the ' +
            'stored date and the event duration; leave due_at and ends_at null. null = unchanged.',
        },
        title: { type: ['string', 'null'] },
        body: { type: ['string', 'null'] },
        due_weekday: {
          type: ['string', 'null'],
          enum: [...WEEKDAYS, null],
          description:
            'The weekday the user named for the NEW date, copied from their words: ' +
            '"pindah ke Sabtu" = saturday. Never derive it from due_at. Null when they ' +
            'gave no new weekday. A weekday that only identifies the item does not ' +
            'count: "meeting Kamis pindah ke jam 5" = null.',
        },
        due_at: {
          type: ['string', 'null'],
          description:
            'New deadline as ISO 8601 with the user timezone offset. Use "none" ' +
            'to remove the deadline; null means unchanged.',
        },
        ends_at: {
          type: ['string', 'null'],
          description:
            'New event end as ISO 8601 with the user timezone offset; null when unchanged.',
        },
        all_day: {
          type: ['boolean', 'null'],
          description: 'New all-day state; null when unchanged.',
        },
        recurrence: {
          type: ['string', 'null'],
          description:
            'New RFC 5545 RRULE. Use "none" when the user wants to stop recurrence.',
        },
        recurrence_until: {
          type: ['string', 'null'],
          description:
            'Recurrence end as ISO 8601. Use "none" to remove the end.',
        },
        lead_minutes: {
          type: ['integer', 'null'],
          minimum: 0,
          maximum: 10080,
          description:
            'New advance-warning minutes. Use 0 to remove the advance warning.',
        },
        priority: {
          type: ['integer', 'null'],
          minimum: 1,
          maximum: 4,
          description:
            'New priority: 1 = Urgent/Mendesak, 2 = High/Tinggi, ' +
            '3 = Normal, 4 = Low/Rendah; null means unchanged.',
        },
        add_tags: {
          type: ['array', 'null'],
          items: { type: 'string' },
          description:
            'Tags to add while preserving existing tags. Send only the new tags; null means none.',
        },
        remove_tags: {
          type: ['array', 'null'],
          items: { type: 'string' },
          description:
            'Tags to remove while preserving all other tags. Send only the removed tags; null means none.',
        },
        kind: { type: ['string', 'null'], enum: [...ITEM_KINDS, null] },
        status: {
          type: ['string', 'null'],
          enum: ['active', 'in_progress', null],
          description:
            'Task Kanban status: active = Not Started, in_progress = In Progress. ' +
            'Use complete_item for Done.',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const id = itemId(args);

    if (!id) return UNKNOWN_ID;

    try {
      const additions = requestedTags(args.add_tags);
      const removals = requestedTags(args.remove_tags);
      if ([...additions, ...removals].some((tag) => tag.length > 50)) {
        return JSON.stringify({
          ok: false,
          reason: 'Setiap tag maksimal 50 karakter.',
        });
      }
      let tags: string[] | undefined;
      if (additions.length > 0 || removals.length > 0) {
        const current = await this.items.findOne(context.user.id, id);
        tags = changedTags(current.tags, additions, removals);
        if (tags.length > 20) {
          return JSON.stringify({
            ok: false,
            reason: 'Satu item maksimal memiliki 20 tag.',
          });
        }
      }
      // Relative moves are computed from the stored time, never by the model.
      let shifted: { dueAt?: string; endsAt?: string } = {};
      const clock = typeof args.new_time === 'string' ? /^([01]?\d|2[0-3])[:.]([0-5]\d)$/u.exec(args.new_time.trim()) : null;
      if (clock) {
        // Only the clock changes: same local date, same duration.
        const current = await this.items.findOne(context.user.id, id);
        if (!current.dueAt) {
          return JSON.stringify({ ok: false, reason: 'Item ini belum punya tanggal, jadi jamnya tidak bisa diganti sendiri.' });
        }
        const local = toOffsetIso(current.dueAt, context.user.timezone);
        const dueAt = new Date(`${local.slice(0, 10)}T${clock[1]!.padStart(2, '0')}:${clock[2]}:00${local.slice(19)}`);
        const delta = dueAt.getTime() - current.dueAt.getTime();
        shifted = {
          dueAt: dueAt.toISOString(),
          ...(current.endsAt ? { endsAt: new Date(current.endsAt.getTime() + delta).toISOString() } : {}),
        };
      }
      if (!clock && typeof args.shift_minutes === 'number' && args.shift_minutes !== 0) {
        const current = await this.items.findOne(context.user.id, id);
        const move = (value: Date | null | undefined) =>
          value ? new Date(value.getTime() + (args.shift_minutes as number) * 60_000).toISOString() : undefined;
        const dueAt = move(current.dueAt);
        if (!dueAt) {
          return JSON.stringify({ ok: false, reason: 'Item ini belum punya waktu, jadi tidak bisa digeser.' });
        }
        shifted = { dueAt, ...(move(current.endsAt) ? { endsAt: move(current.endsAt)! } : {}) };
      }
      const item = await this.items.update(context.user, id, {
        ...shifted,
        ...(typeof args.title === 'string' && { title: args.title }),
        ...(typeof args.body === 'string' && { body: args.body }),
        ...(typeof args.due_at === 'string' && !shifted.dueAt && {
          dueAt: args.due_at === 'none' ? null : args.due_at,
        }),
        ...(typeof args.ends_at === 'string' && !shifted.endsAt && { endsAt: args.ends_at }),
        ...(typeof args.all_day === 'boolean' && { allDay: args.all_day }),
        ...(typeof args.recurrence === 'string' && {
          recurrence: args.recurrence === 'none' ? null : args.recurrence,
        }),
        ...(typeof args.recurrence_until === 'string' && {
          recurrenceUntil:
            args.recurrence_until === 'none' ? null : args.recurrence_until,
        }),
        ...(typeof args.lead_minutes === 'number' && {
          leadMinutes: args.lead_minutes > 0 ? args.lead_minutes : null,
        }),
        ...(typeof args.priority === 'number' && { priority: args.priority }),
        ...(tags !== undefined && { tags }),
        ...(typeof args.kind === 'string' && { kind: args.kind as never }),
        ...(typeof args.status === 'string' && {
          status: args.status as 'active' | 'in_progress',
        }),
      });
      const conflicts = await this.items.conflictsFor(context.user.id, item);

      return JSON.stringify({
        ok: true,
        ...describeItem(item, context.user.timezone),
        conflicts: conflicts.map((conflict) =>
          describeItem(conflict, context.user.timezone),
        ),
      });
    } catch (error) {
      return failure(error, this.logger, 'update_item');
    }
  }
}

/** Soft delete: `deleted_at` is the only undo a chat user has (03 §prinsip 3). */
@Injectable()
export class DeleteItemTool implements AgentTool {
  private readonly logger = new Logger(DeleteItemTool.name);

  constructor(private readonly items: ItemsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'delete_item',
    description:
      'Delete one item per call. If multiple items match and the user did not ' +
      'explicitly select all or both, ask which one. If the user explicitly ' +
      'selects multiple items, call this once for each selected id.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['id'],
      properties: { id: ID_PARAM },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const id = itemId(args);

    if (!id) return UNKNOWN_ID;

    try {
      await this.items.remove(context.user.id, id);

      return JSON.stringify({ ok: true, id: args.id });
    } catch (error) {
      return failure(error, this.logger, 'delete_item');
    }
  }
}

/** Answers "hari ini ngapain aja" (F04 §4.2), and agenda views in the dashboard. */
@Injectable()
export class GetAgendaTool implements AgentTool {
  private readonly logger = new Logger(GetAgendaTool.name);

  constructor(private readonly items: ItemsService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'get_agenda',
    description:
      'Get the user’s scheduled agenda for a time range plus unfinished tasks. ' +
      'Use this for questions such as “what is on my schedule today?”.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['from', 'to', 'scheduled_offset', 'task_offset'],
      properties: {
        from: {
          type: 'string',
          description: 'ISO 8601 with the user timezone offset',
        },
        to: {
          type: 'string',
          description: 'ISO 8601 with the user timezone offset',
        },
        scheduled_offset: {
          type: ['integer', 'null'],
          minimum: 0,
          description:
            'Start with 0. Continue from scheduled_next_offset when the user asks for all agenda items.',
        },
        task_offset: {
          type: ['integer', 'null'],
          minimum: 0,
          description:
            'Start with 0. Continue from task_next_offset when the user asks for all unfinished undated tasks.',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    try {
      const scheduledOffset = pageOffset(args.scheduled_offset);
      const taskOffset = pageOffset(args.task_offset);
      const [[dated, scheduledTotal], [taskCandidates, taskCandidateTotal]] =
        await Promise.all([
          this.items.list(context.user.id, {
            dueAfter: String(args.from),
            dueBefore: String(args.to),
            limit: TOOL_PAGE_SIZE,
            offset: scheduledOffset,
          }),
          this.items.list(context.user.id, {
            kind: ['task'],
            limit: TOOL_PAGE_SIZE,
            offset: taskOffset,
          }),
        ]);
      const openTasks = taskCandidates.filter((item) => !item.dueAt);

      return JSON.stringify({
        ok: true,
        scheduled_offset: scheduledOffset,
        scheduled_shown: dated.length,
        scheduled_total: scheduledTotal,
        scheduled_next_offset: nextOffset(
          scheduledOffset,
          dated.length,
          scheduledTotal,
        ),
        scheduled: dated.map((item) =>
          describeItem(item, context.user.timezone),
        ),
        // Undated tasks: the material F04 §4.3 turns into nudges, and the
        // "yang belum kelar" half of the reply.
        task_offset: taskOffset,
        task_candidates_shown: taskCandidates.length,
        task_candidates_total: taskCandidateTotal,
        task_next_offset: nextOffset(
          taskOffset,
          taskCandidates.length,
          taskCandidateTotal,
        ),
        open_tasks: openTasks.map((item) =>
          describeItem(item, context.user.timezone),
        ),
      });
    } catch (error) {
      return failure(error, this.logger, 'get_agenda');
    }
  }
}
