import { HttpException, Injectable, Logger } from '@nestjs/common';
import { vaultCopy } from '../../vault/vault.copy.js';
import { VaultService } from '../../vault/vault.service.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const UNKNOWN_ENTRY = JSON.stringify({
  ok: false,
  reason: 'Itu bukan id isi brankas. Lihat daftarnya dulu pakai open_vault.',
});

function failed(error: unknown, logger: Logger, what: string): string {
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

/**
 * F07 §4, the last row of the table: vault content reaches the model only when
 * the user asks about it directly. This tool is what "directly" means in code
 * — an explicit call the model has to decide to make, rather than a filter it
 * might forget, and every use of it lands in `audit_log`.
 *
 * Listing and opening are one tool rather than two because the model is
 * usually one step away from the other: "nomor rekening BCA aku berapa" is a
 * search for the label followed by a read of the one that matched, and
 * splitting it would spend two turns on one question.
 */
@Injectable()
export class OpenVaultTool implements AgentTool {
  private readonly logger = new Logger(OpenVaultTool.name);

  constructor(private readonly vault: VaultService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'open_vault',
    description:
      'List or open separately stored sensitive vault data such as account ' +
      'numbers, identity numbers, passwords, and important documents. Without ' +
      'an id, list titles only and never contents. With an id, open exactly one ' +
      'entry, only when the user explicitly asks for its contents; every open is ' +
      'audited. Vault contents never appear in ordinary search, so try this after ' +
      'search_memory returns nothing for an apparently sensitive request.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['query', 'id'],
      properties: {
        query: {
          type: ['string', 'null'],
          description: 'Keywords to filter titles; null for all entries',
        },
        id: {
          type: ['string', 'null'],
          description: 'Id from the list to open content; null to list only',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const id = typeof args.id === 'string' ? args.id : '';
    const copy = vaultCopy(context.user.locale);

    try {
      if (id) {
        if (!UUID.test(id)) return UNKNOWN_ENTRY;

        const entry = await this.vault.open(context.user, id, 'chat');

        return JSON.stringify({
          ok: true,
          id: entry.id,
          title: entry.title,
          content: entry.content,
          tags: entry.tags,
          // Said back to the model so the reply can be honest about it without
          // the instructions having to carry the sentence.
          note: copy.sensitiveNote,
        });
      }

      const query = typeof args.query === 'string' ? args.query.trim() : '';
      const [entries, total] = await this.vault.list(
        context.user.id,
        query || undefined,
        20,
      );

      return JSON.stringify({
        ok: true,
        found: entries.length,
        total,
        // Titles only. The list endpoint cannot return content at all, which
        // is what stops a "list everything" from becoming a bulk decrypt.
        entries: entries.map((entry) => ({
          id: entry.id,
          title: entry.summary ?? copy.untitled,
          tags: entry.tags,
        })),
        ...(entries.length === 0 && { hint: copy.empty }),
      });
    } catch (error) {
      return failed(error, this.logger, 'open_vault');
    }
  }
}

/**
 * The undo of F07 §4 and §8, in both directions: what satsy locked by mistake
 * comes back out, and what it missed can be locked afterwards.
 *
 * This is the tool that makes automatic detection acceptable at all. Guessing
 * towards the vault is only safe while being wrong costs the user one sentence.
 */
@Injectable()
export class SetSecretTool implements AgentTool {
  private readonly logger = new Logger(SetSecretTool.name);

  constructor(private readonly vault: VaultService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'set_secret',
    description:
      'Move one memory or note into the vault, or remove it from the vault. ' +
      'Use secret true when the user says an existing memory is private. Use ' +
      'secret false when the user says vault detection was wrong. The id comes ' +
      'from search_memory or open_vault.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['id', 'secret'],
      properties: {
        id: { type: 'string', description: 'Memory or vault-entry id' },
        secret: {
          type: 'boolean',
          description: 'true to vault, false to remove from the vault',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    const id = typeof args.id === 'string' ? args.id : '';

    if (!UUID.test(id)) return UNKNOWN_ENTRY;

    try {
      const secret = args.secret === true;
      const memory = secret
        ? await this.vault.mark(context.user, id)
        : await this.vault.unmark(context.user, id);

      return JSON.stringify({
        ok: true,
        id: memory.id,
        title: memory.summary,
        in_vault: memory.isVault,
      });
    } catch (error) {
      return failed(error, this.logger, 'set_secret');
    }
  }
}
