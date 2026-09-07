import { HttpException, Injectable, Logger } from '@nestjs/common';
import { CHANNELS, type Channel } from '../../../common/types/channel.type.js';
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
      'Ubah preferensi akun ketika pengguna memintanya dengan bahasa alami. ' +
      'Persona yang tersedia adalah tiga peran: ringkas (Asisten) — staf yang ' +
      'melapor, memakai saya dan Anda; ramah (Sobat) — teman dekat yang hangat ' +
      'tanpa bertele-tele; tegas (Mandor) — pengawas yang menghitung, menagih, ' +
      'dan selalu memberi langkah berikutnya. Petakan permintaan bahasa alami ' +
      'ke peran yang paling dekat: "jadi kayak Jarvis" atau "yang formal aja" ' +
      'jadi ringkas, "santai aja" jadi ramah, "mandorin aku" atau "galakin" ' +
      'jadi tegas. Zona waktu wajib nama IANA ' +
      'yang pasti, misalnya Asia/Jakarta atau Asia/Makassar; kalau kota atau ' +
      'zona waktunya ambigu, tanya dulu. Setelah berhasil, jelaskan field yang ' +
      'berubah dan efeknya. Field yang tidak berubah diisi null.',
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
          description: 'Nama zona waktu IANA yang tidak ambigu, atau null',
        },
        locale: {
          type: ['string', 'null'],
          enum: ['id-ID', null],
        },
        primary_channel: {
          type: ['string', 'null'],
          enum: ['telegram', 'whatsapp', null],
          description: 'Harus sudah tertaut dan aktif di akun pengguna',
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
    if (typeof args.locale === 'string' && args.locale !== 'id-ID') {
      return unsupported('bahasa', ['id-ID']);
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
        locale: args.locale as 'id-ID',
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
