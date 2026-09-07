import { Injectable, Logger } from '@nestjs/common';
import { telegramHtml } from './telegram-format.js';
import type { Channel } from '../../../common/types/channel.type.js';
import {
  ChannelUnavailableError,
  type ChannelAdapter,
  type ChannelHealth,
  type InboundMessage,
  type MediaRef,
  type OutboundMessage,
  type SendResult,
} from '../channel-adapter.js';
import {
  TelegramApi,
  type TelegramMessage,
  type TelegramUpdate,
} from './telegram-api.js';

const POLL_TIMEOUT_SECONDS = 30;
const ERROR_BACKOFF_MS = 3000;
/** Enough to cover a retry storm; Redis replaces this once the queue exists. */
const SENT_KEYS_KEPT = 2000;

/**
 * Telegram over long polling. `start()` opens the connection itself, unlike
 * the WhatsApp adapter where it registers a webhook — the asymmetry
 * 02-arsitektur-teknis.md §3.1 describes.
 *
 * Long polling and not a webhook because it needs no public URL, which means
 * it runs identically on a laptop and on the VPS. A webhook is the better
 * choice at scale and can replace `start()` without anything else moving.
 */
@Injectable()
export class TelegramAdapter implements ChannelAdapter {
  readonly channel: Channel = 'telegram';

  private readonly logger = new Logger(TelegramAdapter.name);
  private readonly sentKeys = new Set<string>();
  private controller: AbortController | null = null;
  private offset = 0;
  private running = false;

  constructor(private readonly api: TelegramApi) {}

  async start(
    onMessage: (message: InboundMessage) => Promise<void>,
  ): Promise<void> {
    if (this.running) {
      return;
    }

    const me = await this.api.getMe();
    this.logger.log(`Polling as @${me.username ?? me.first_name}`);

    this.running = true;
    this.controller = new AbortController();
    void this.poll(onMessage);
  }

  async stop(): Promise<void> {
    this.running = false;
    this.controller?.abort();
    this.controller = null;
  }

  async send(to: string, message: OutboundMessage): Promise<SendResult> {
    // The key is what stops a retry from sending the same reminder twice.
    if (this.sentKeys.has(message.idempotencyKey)) {
      if (message.media && message.text)
        await this.send(to, {
          text: message.text,
          buttons: message.buttons,
          idempotencyKey: `${message.idempotencyKey}:text`,
        });
      return { channelMessageId: '', deduplicated: true };
    }

    if (message.media) {
      const sent = await this.api.sendDocument(
        to,
        message.media.data,
        message.media.fileName,
      );
      // Keep a separate key for the text so a retry after document delivery
      // does not duplicate the file if sending its accompanying text fails.
      this.remember(message.idempotencyKey);
      if (message.text)
        await this.send(to, {
          text: message.text,
          buttons: message.buttons,
          idempotencyKey: `${message.idempotencyKey}:text`,
        });
      return { channelMessageId: String(sent.message_id), deduplicated: false };
    }

    const sent = await this.api.sendMessage({
      chat_id: to,
      text: telegramHtml(message.text),
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...(message.buttons?.length && {
        reply_markup: {
          inline_keyboard: [
            message.buttons.map((button) => ({
              text: button.label,
              callback_data: button.value,
            })),
          ],
        },
      }),
    });

    this.remember(message.idempotencyKey);

    return { channelMessageId: String(sent.message_id), deduplicated: false };
  }

  /** Telegram clears this by itself after five seconds, or when a message arrives. */
  async typing(to: string): Promise<void> {
    await this.api.sendChatAction(to, 'typing');
  }

  async fetchMedia(ref: MediaRef): Promise<Buffer> {
    const file = await this.api.getFile(ref.id);

    if (!file.file_path) {
      throw new ChannelUnavailableError(
        'telegram',
        `File ${ref.id} has no path`,
      );
    }

    return this.api.downloadFile(file.file_path);
  }

  async health(): Promise<ChannelHealth> {
    try {
      await this.api.getMe();

      return { channel: this.channel, connected: true };
    } catch (error) {
      return { channel: this.channel, connected: false, detail: String(error) };
    }
  }

  private async poll(
    onMessage: (message: InboundMessage) => Promise<void>,
  ): Promise<void> {
    while (this.running) {
      try {
        const updates = await this.api.getUpdates(
          this.offset,
          POLL_TIMEOUT_SECONDS,
          this.controller?.signal,
        );

        for (const update of updates) {
          const inbound = this.normalise(update);
          if (inbound) await onMessage(inbound);
          // Acknowledge only after the gateway committed the inbox entry.
          // If persistence fails, retry this update after backoff. Invalid or
          // irrelevant updates are skipped without blocking the stream.
          this.offset = update.update_id + 1;
        }
      } catch (error) {
        if (!this.running) {
          return;
        }

        this.logger.warn(`Polling failed, retrying: ${String(error)}`);
        await new Promise((resolve) => setTimeout(resolve, ERROR_BACKOFF_MS));
      }
    }
  }

  /** Returns null for updates satsy has nothing to do with. */
  normalise(update: TelegramUpdate): InboundMessage | null {
    if (update.callback_query) {
      const query = update.callback_query;
      void this.api.answerCallbackQuery(query.id).catch(() => undefined);

      if (!query.message || !query.data) {
        return null;
      }

      return {
        channel: 'telegram',
        channelUserId: String(query.message.chat.id),
        channelMessageId: `cb:${query.id}`,
        receivedAt: new Date(),
        text: query.data,
        replyToMessageId: String(query.message.message_id),
        raw: update,
      };
    }

    const message = update.message ?? update.edited_message;

    if (!message || message.from?.is_bot) {
      return null;
    }

    const media = this.mediaFrom(message);

    if (!message.text && !message.caption && media.length === 0) {
      return null;
    }

    return {
      channel: 'telegram',
      channelUserId: String(message.chat.id),
      channelMessageId: String(message.message_id),
      receivedAt: new Date(message.date * 1000),
      text: message.text ?? message.caption,
      ...(media.length > 0 && { media }),
      ...(message.reply_to_message && {
        replyToMessageId: String(message.reply_to_message.message_id),
      }),
      raw: update,
    };
  }

  private mediaFrom(message: TelegramMessage): MediaRef[] {
    const media: MediaRef[] = [];

    // Telegram sends a photo as several sizes; the last is the largest.
    const photo = message.photo?.at(-1);

    if (photo) {
      media.push({
        id: photo.file_id,
        kind: 'image',
        sizeBytes: photo.file_size,
      });
    }

    const voice = message.voice ?? message.audio;

    if (voice) {
      media.push({
        id: voice.file_id,
        kind: 'audio',
        mimeType: voice.mime_type,
        sizeBytes: voice.file_size,
        ...(voice.duration !== undefined && {
          durationSeconds: voice.duration,
        }),
      });
    }

    if (message.video) {
      media.push({
        id: message.video.file_id,
        kind: 'video',
        sizeBytes: message.video.file_size,
      });
    }

    if (message.document) {
      media.push({
        id: message.document.file_id,
        kind: 'document',
        mimeType: message.document.mime_type,
        fileName: message.document.file_name,
        sizeBytes: message.document.file_size,
      });
    }

    return media;
  }

  private remember(key: string): void {
    this.sentKeys.add(key);

    if (this.sentKeys.size > SENT_KEYS_KEPT) {
      const oldest = this.sentKeys.values().next().value;

      if (oldest !== undefined) {
        this.sentKeys.delete(oldest);
      }
    }
  }
}
