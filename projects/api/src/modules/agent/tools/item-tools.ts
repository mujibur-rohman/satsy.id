import { HttpException, Injectable, Logger } from '@nestjs/common';
import {
  ITEM_KINDS,
  ITEM_STATUSES,
  type Item,
} from '../../../database/entities/index.js';
import { ItemsService } from '../../items/items.service.js';
import { toOffsetIso } from '../local-time.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

/**
 * F04 §4.2: at most seven items in a reply. Past that the model is told to
 * summarise and offer a filter, because this is read on a phone screen while
 * walking.
 */
const MAX_RESULTS = 7;

/** The shape every item tool hands back, small enough not to bloat the prompt. */
function describeItem(item: Item, timezone: string): Record<string, unknown> {
  return {
    id: item.id,
    kind: item.kind,
    status: item.status,
    title: item.title,
    contact_email: item.contactEmail,
    contact_phone: item.contactPhone,
    contact_company: item.contactCompany,
    target_contact_id: item.targetContactId,
    target_label: item.targetLabel,
    due_at: item.dueAt ? toOffsetIso(item.dueAt, timezone) : null,
    recurrence: item.recurrence,
    recurrence_until: item.recurrenceUntil
      ? toOffsetIso(item.recurrenceUntil, timezone)
      : null,
    lead_minutes: item.leadMinutes,
    priority: item.priority,
    board_column:
      item.kind === 'task'
        ? ({
            active: 'belum_dimulai',
            in_progress: 'dikerjakan',
            done: 'selesai',
          } as Record<string, string>)[item.status]
        : undefined,
    /** How long a task has sat untouched — F04 §4.2 wants the number, not a phrase. */
    stale_days: item.kind === 'task' ? daysSince(item.updatedAt) : undefined,
  };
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
  description: 'Id item, didapat dari search_items atau get_agenda.',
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
      'Cari item milik pengguna. Pakai ini sebelum menyelesaikan, menunda, ' +
      'mengubah, atau menghapus sesuatu yang pengguna sebut dengan kata-kata, ' +
      'supaya kamu tahu item mana yang dimaksud.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['query', 'kind', 'status'],
      properties: {
        query: {
          type: ['string', 'null'],
          description: 'Potongan judul yang dicari',
        },
        kind: { type: ['string', 'null'], enum: [...ITEM_KINDS, null] },
        status: {
          type: ['string', 'null'],
          enum: [...ITEM_STATUSES, null],
          description: 'Kosongkan untuk yang masih aktif dan tertunda saja',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    try {
      const [items, total] = await this.items.list(context.user.id, {
        q: typeof args.query === 'string' ? args.query : undefined,
        kind: typeof args.kind === 'string' ? [args.kind as never] : undefined,
        status:
          typeof args.status === 'string' ? [args.status as never] : undefined,
        limit: MAX_RESULTS,
      });

      return JSON.stringify({
        ok: true,
        total,
        truncated: total > items.length,
        items: items.map((item) => describeItem(item, context.user.timezone)),
      });
    } catch (error) {
      return failure(error, this.logger, 'search_items');
    }
  }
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
      'Tandai satu item selesai. Kalau lebih dari satu item cocok dengan yang ' +
      'pengguna sebut, jangan menebak — tanyakan yang mana.',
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
      const item = await this.items.complete(context.user.id, id);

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
      'Tunda satu pengingat. Isi minutes untuk penundaan relatif ("tunda satu ' +
      'jam"), atau until untuk waktu tertentu ("tunda sampai jumat pagi").',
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
          description: 'ISO 8601 dengan offset zona waktu pengguna',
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
      const item = await this.items.snooze(context.user.id, id, {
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
      'Ubah item yang sudah ada: judul, isi, waktu, pengulangan, prioritas, ' +
      'jenis, atau kolom tugas di Kanban. Hanya isi field yang berubah. Untuk ' +
      'menyelesaikan tugas, gunakan complete_item.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: [
        'id',
        'title',
        'body',
        'contact_email',
        'contact_phone',
        'contact_company',
        'target_contact_id',
        'target_label',
        'due_at',
        'recurrence',
        'recurrence_until',
        'lead_minutes',
        'priority',
        'kind',
        'status',
      ],
      properties: {
        id: ID_PARAM,
        title: { type: ['string', 'null'] },
        body: { type: ['string', 'null'] },
        contact_email: {
          type: ['string', 'null'],
          description: 'Email kontak baru; null jika tidak berubah',
        },
        contact_phone: {
          type: ['string', 'null'],
          description: 'Nomor telepon kontak baru; null jika tidak berubah',
        },
        contact_company: {
          type: ['string', 'null'],
          description: 'Perusahaan kontak baru; null jika tidak berubah',
        },
        target_contact_id: {
          type: ['string', 'null'],
          description:
            'Id kontak terkait; string "none" untuk melepas, null jika tidak berubah',
        },
        target_label: {
          type: ['string', 'null'],
          description:
            'Nama kontak terkait; string "none" untuk melepas, null jika tidak berubah',
        },
        due_at: {
          type: ['string', 'null'],
          description: 'ISO 8601 dengan offset zona waktu pengguna',
        },
        recurrence: {
          type: ['string', 'null'],
          description:
            'RRULE RFC 5545 baru, mis. FREQ=DAILY, FREQ=WEEKLY;BYDAY=MO, ' +
            'FREQ=MONTHLY;BYMONTHDAY=25. Isi "none" kalau pengguna mau ' +
            'berhenti mengulang dan cukup sekali saja.',
        },
        recurrence_until: {
          type: ['string', 'null'],
          description:
            'Batas akhir pengulangan, ISO 8601. Isi "none" untuk mencabut ' +
            'batasnya.',
        },
        lead_minutes: {
          type: ['integer', 'null'],
          minimum: 0,
          maximum: 10080,
          description:
            'Ancang-ancang baru dalam menit. Isi 0 kalau pengguna tidak mau ' +
            'diingatkan lebih awal lagi.',
        },
        priority: { type: ['integer', 'null'], minimum: 1, maximum: 4 },
        kind: { type: ['string', 'null'], enum: [...ITEM_KINDS, null] },
        status: {
          type: ['string', 'null'],
          enum: ['active', 'in_progress', null],
          description:
            'Kolom Kanban baru untuk tugas: active = Belum dimulai, ' +
            'in_progress = Dikerjakan. Untuk Selesai gunakan complete_item.',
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
      const item = await this.items.update(context.user.id, id, {
        ...(typeof args.title === 'string' && { title: args.title }),
        ...(typeof args.body === 'string' && { body: args.body }),
        ...(typeof args.contact_email === 'string' && {
          contactEmail: clearableString(args.contact_email),
        }),
        ...(typeof args.contact_phone === 'string' && {
          contactPhone: clearableString(args.contact_phone),
        }),
        ...(typeof args.contact_company === 'string' && {
          contactCompany: clearableString(args.contact_company),
        }),
        ...(typeof args.target_contact_id === 'string' && {
          targetContactId: clearableString(args.target_contact_id),
        }),
        ...(typeof args.target_label === 'string' && {
          targetLabel: clearableString(args.target_label),
        }),
        ...(typeof args.due_at === 'string' && { dueAt: args.due_at }),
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
        ...(typeof args.kind === 'string' && { kind: args.kind as never }),
        ...(typeof args.status === 'string' && {
          status: args.status as 'active' | 'in_progress',
        }),
      });

      return JSON.stringify({
        ok: true,
        ...describeItem(item, context.user.timezone),
      });
    } catch (error) {
      return failure(error, this.logger, 'update_item');
    }
  }
}

function clearableString(value: string): string | null {
  const cleaned = value.trim();
  return cleaned && cleaned !== 'none' ? cleaned : null;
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
      'Hapus satu item. Kalau lebih dari satu item cocok, tanyakan yang mana ' +
      'sebelum menghapus.',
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
      'Ambil agenda pengguna dalam rentang waktu, plus tugas yang belum kelar. ' +
      'Pakai ini untuk pertanyaan seperti "hari ini ngapain aja".',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['from', 'to'],
      properties: {
        from: {
          type: 'string',
          description: 'ISO 8601 dengan offset zona waktu pengguna',
        },
        to: {
          type: 'string',
          description: 'ISO 8601 dengan offset zona waktu pengguna',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    try {
      const [dated] = await this.items.list(context.user.id, {
        dueAfter: String(args.from),
        dueBefore: String(args.to),
        limit: MAX_RESULTS,
      });
      const [openTasks] = await this.items.list(context.user.id, {
        kind: ['task'],
        limit: MAX_RESULTS,
      });

      return JSON.stringify({
        ok: true,
        scheduled: dated.map((item) =>
          describeItem(item, context.user.timezone),
        ),
        // Undated tasks: the material F04 §4.3 turns into nudges, and the
        // "yang belum kelar" half of the reply.
        open_tasks: openTasks
          .filter((item) => !item.dueAt)
          .map((item) => describeItem(item, context.user.timezone)),
      });
    } catch (error) {
      return failure(error, this.logger, 'get_agenda');
    }
  }
}
