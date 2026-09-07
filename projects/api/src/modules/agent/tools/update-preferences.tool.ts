import { HttpException, Injectable, Logger } from '@nestjs/common';
import { CHANNELS, type Channel } from '../../../common/types/channel.type.js';
import {
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from '../../../common/types/locale.type.js';
import { PERSONAS, type Persona } from '../../../database/entities/index.js';
import { UserPreferencesService } from '../../users/user-preferences.service.js';
import type { ToolDefinition } from '../responses-client.js';
import type { AgentTool, ToolContext } from './agent-tool.js';

@Injectable()
export class UpdatePreferencesTool implements AgentTool {
  private readonly logger = new Logger(UpdatePreferencesTool.name);

  constructor(private readonly preferences: UserPreferencesService) {}

  readonly definition: ToolDefinition = {
    type: 'function',
    name: 'update_preferences',
    description:
      'Change account preferences when requested in natural language. Available ' +
      'personas are ringkas (Assistant: concise staff report), ramah (Companion: ' +
      'warm and conversational), and tegas (Coach: firm, factual accountability). ' +
      'Map Indonesian or English requests to the nearest role. Locale can be ' +
      'id-ID (Bahasa Indonesia) or en-US (English); a locale change takes effect ' +
      'immediately, so confirm it in the newly selected language. A timezone must ' +
      'be an unambiguous IANA name such as Asia/Jakarta or Asia/Makassar; ask one ' +
      'question if the city or timezone is ambiguous. Explain changed fields and ' +
      'their effects after success. Send null for every unchanged field.',
    strict: true,
    parameters: {
      type: 'object',
      additionalProperties: false,
      required: ['persona', 'timezone', 'locale', 'primary_channel'],
      properties: {
        persona: {
          type: ['string', 'null'],
          enum: ['ringkas', 'ramah', 'tegas', null],
        },
        timezone: {
          type: ['string', 'null'],
          description: 'An unambiguous IANA timezone name, or null',
        },
        locale: {
          type: ['string', 'null'],
          enum: [...SUPPORTED_LOCALES, null],
        },
        primary_channel: {
          type: ['string', 'null'],
          enum: ['telegram', 'whatsapp', null],
          description: 'Must already be linked and active on the user account',
        },
      },
    },
  };

  async run(
    args: Record<string, unknown>,
    context: ToolContext,
  ): Promise<string> {
    if (
      typeof args.persona === 'string' &&
      !PERSONAS.includes(args.persona as Persona)
    ) {
      return unsupported('persona', PERSONAS);
    }
    if (
      typeof args.locale === 'string' &&
      !SUPPORTED_LOCALES.includes(args.locale as SupportedLocale)
    ) {
      return unsupported('locale', SUPPORTED_LOCALES);
    }
    if (
      typeof args.primary_channel === 'string' &&
      !CHANNELS.includes(args.primary_channel as Channel)
    ) {
      return unsupported('kanal', CHANNELS);
    }

    const patch = {
      ...(typeof args.persona === 'string' && {
        persona: args.persona as Persona,
      }),
      ...(typeof args.timezone === 'string' && {
        timezone: args.timezone,
      }),
      ...(typeof args.locale === 'string' && {
        locale: args.locale as SupportedLocale,
      }),
      ...(typeof args.primary_channel === 'string' && {
        primaryChannel: args.primary_channel as Channel,
      }),
    };

    if (Object.keys(patch).length === 0) {
      return JSON.stringify({
        ok: false,
        reason: 'Tidak ada preferensi yang diminta untuk diubah.',
      });
    }

    try {
      const before = {
        timezone: context.user.timezone,
        locale: context.user.locale,
        primaryChannel: context.user.primaryChannel,
      };
      const result = await this.preferences.update(context.user, patch);
      context.user.timezone = result.timezone;
      context.user.locale = result.locale;
      context.user.primaryChannel = result.primaryChannel;

      return JSON.stringify({
        ok: true,
        preferences: result,
        effects: {
          timezoneChanged: before.timezone !== result.timezone,
          remindersRescheduled: before.timezone !== result.timezone,
          primaryChannelChanged:
            before.primaryChannel !== result.primaryChannel,
          localeChanged: before.locale !== result.locale,
        },
      });
    } catch (error) {
      if (error instanceof HttpException) {
        const body = error.getResponse();
        const message =
          typeof body === 'string'
            ? body
            : ((body as { message?: string | string[] }).message ??
              error.message);
        return JSON.stringify({
          ok: false,
          reason: Array.isArray(message) ? message.join('; ') : message,
        });
      }

      this.logger.error('update_preferences failed', error);
      return JSON.stringify({
        ok: false,
        reason: 'Terjadi gangguan teknis saat mengubah preferensi.',
      });
    }
  }
}

function unsupported(field: string, choices: readonly string[]): string {
  return JSON.stringify({
    ok: false,
    reason: `${field} tidak tersedia. Pilih salah satu: ${choices.join(', ')}.`,
  });
}
