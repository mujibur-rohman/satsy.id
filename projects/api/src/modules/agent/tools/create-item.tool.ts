import { HttpException, Injectable, Logger } from '@nestjs/common';
import { ITEM_KINDS } from '../../../database/entities/index.js';
import { ItemsService } from '../../items/items.service.js';
import { toOffsetIso } from '../local-time.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

/**
 * 04-desain-ai-agent.md §5. One tool for all five kinds, with `kind` as a
 * parameter, mirroring the single `items` table.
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
      'Buat item baru: pengingat, tugas, catatan, acara, atau kontak. ' +
      'Panggil ini segera ketika pengguna menyebutkan sesuatu yang perlu ' +
      'diingat atau dikerjakan — jangan menunggu konfirmasi.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: [
        'kind',
        'title',
        'body',
        'due_at',
        'recurrence',
        'priority',
        'tags',
      ],
      properties: {
        kind: { type: 'string', enum: [...ITEM_KINDS] },
        title: {
          type: 'string',
          description: 'Ringkas, seperti yang diucapkan pengguna',
        },
        body: { type: ['string', 'null'] },
        due_at: {
          type: ['string', 'null'],
          description:
            'ISO 8601 dengan offset zona waktu pengguna. Hitung dari waktu ' +
            'sekarang yang diberikan di pesan terakhir.',
        },
        recurrence: {
          type: ['string', 'null'],
          description: 'RRULE RFC 5545, mis. FREQ=WEEKLY;BYDAY=MO',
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
    const kind = String(args.kind ?? 'note');
    const title = String(args.title ?? '').trim();

    if (!title) {
      return 'Gagal: judul item tidak boleh kosong.';
    }

    try {
      const item = await this.items.create(context.user, {
        kind: kind as (typeof ITEM_KINDS)[number],
        title,
        body: optionalString(args.body),
        dueAt: optionalString(args.due_at),
        recurrence: optionalString(args.recurrence),
        priority: optionalNumber(args.priority),
        tags: Array.isArray(args.tags) ? args.tags.map(String) : undefined,
        sourceMessageId: context.messageId,
      });

      return JSON.stringify({
        ok: true,
        ...(item.kind !== kind && {
          warning:
            'Kuota capture habis; disimpan sebagai catatan tanpa pengingat. Tawarkan upgrade ke Pro.',
        }),
        id: item.id,
        kind: item.kind,
        title: item.title,
        due_at: item.dueAt
          ? toOffsetIso(item.dueAt, context.user.timezone)
          : null,
      });
    } catch (error) {
      // The quota refusal and the past-due refusal both arrive here. The model
      // needs to be told what went wrong so it can pass it on in its own
      // words, which is why this is an output and not a throw.
      if (error instanceof HttpException) {
        return JSON.stringify({ ok: false, reason: describe(error) });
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

function optionalString(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 ? value : undefined;
}

function optionalNumber(value: unknown): number | undefined {
  return typeof value === 'number' ? value : undefined;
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
