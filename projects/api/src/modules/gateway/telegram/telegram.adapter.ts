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
const TELEGRAM_TEXT_LIMIT = 4096;
/** Enough to cover a retry storm; Redis replaces this once the queue exists. */
const SENT_KEYS_KEPT = 2000;

/**
 * Split before sending rather than dropping the tail of a long agenda. The
 * limit is measured after HTML escaping because Telegram validates the final
 * payload, not the source text. Paragraph and line boundaries keep lists
 * readable; the binary search also handles a single exceptionally long line.
 */
export function telegramTextChunks(text: string): string[] {
  if (telegramHtml(text).length <= TELEGRAM_TEXT_LIMIT) return [text];

  const chunks: string[] = [];
  let remaining = text;

  while (remaining) {
    let low = 1;
    let high = remaining.length;
    let fitting = 0;

    while (low <= high) {
      const middle = Math.floor((low + high) / 2);
      if (
        telegramHtml(remaining.slice(0, middle)).length <= TELEGRAM_TEXT_LIMIT
      ) {
        fitting = middle;
        low = middle + 1;
      } else {
        high = middle - 1;
      }
    }

    // Do not leave half of a surrogate pair at either end of a message.
    if (
      fitting > 0 &&
      fitting < remaining.length &&
      /[\uD800-\uDBFF]/.test(remaining[fitting - 1])
    ) {
      fitting -= 1;
    }

    let boundary = fitting;
    const minimumReadableBoundary = Math.floor(fitting / 2);
    for (const separator of ['\n\n', '\n', ' ']) {
      const candidate = remaining.lastIndexOf(separator, fitting - 1);
      if (candidate >= minimumReadableBoundary) {
        boundary = candidate + separator.length;
        break;
      }
    }

    // Every Unicode character escapes to far fewer than 4096 bytes, so this
    // is defensive only and guarantees progress for malformed input too.
    if (boundary <= 0) boundary = Math.max(1, fitting);

    chunks.push(remaining.slice(0, boundary).trimEnd());
    remaining = remaining.slice(boundary).trimStart();
  }

  return chunks;
}

export function groupMessageAddressesBot(
  message: TelegramMessage,
  botId?: number,
  botUsername?: string,
): boolean {
  if (botId && message.reply_to_message?.from?.id === botId) return true;
  if (!botUsername) return false;
  const text = message.text ?? message.caption ?? '';
  const entities = message.text ? message.entities : message.caption_entities;
  return (entities ?? []).some(
    (entity) =>
      entity.type === 'mention' &&
      text.slice(entity.offset, entity.offset + entity.length).toLowerCase() ===
        `@${botUsername.toLowerCase()}`,
  );
}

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
  private botId?: number;
  private botUsername?: string;

  constructor(private readonly api: TelegramApi) {}

  async start(
    onMessage: (message: InboundMessage) => Promise<void>,
  ): Promise<void> {
    if (this.running) {
      return;
    }

    this.running = true;
    const controller = new AbortController();
    this.controller = controller;
    void this.poll(onMessage);
    // Identity is useful boot diagnostics, not a prerequisite for receiving
    // messages. A transient getMe timeout during a hot reload used to leave
    // this process alive but permanently idle until the next restart.
    void this.api
      .getMe(controller.signal)
      .then((me) => {
        this.botId = me.id;
        this.botUsername = me.username;
        this.logger.log(`Polling as @${me.username ?? me.first_name}`);
      })
      .catch((error) => {
        if (this.running) {
          this.logger.warn(
            `Could not verify Telegram identity; polling remains active: ${String(error)}`,
          );
        }
      });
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

    const chunks = telegramTextChunks(message.text);
    let channelMessageId = '';
    let sentAny = false;

    for (const [index, chunk] of chunks.entries()) {
      const chunkKey =
        chunks.length === 1
          ? message.idempotencyKey
          : `${message.idempotencyKey}:part:${index + 1}`;
      if (this.sentKeys.has(chunkKey)) continue;

      const isLast = index === chunks.length - 1;
      const sent = await this.api.sendMessage({
        chat_id: to,
        text: telegramHtml(chunk),
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        ...(isLast &&
          message.buttons?.length && {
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

      channelMessageId = String(sent.message_id);
      sentAny = true;
      this.remember(chunkKey);
    }

    // The parent key means every chunk made it. A retry after a partial
    // failure sees only the part keys and resumes at the first missing part.
    this.remember(message.idempotencyKey);

    return { channelMessageId, deduplicated: !sentAny };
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
    if (update.my_chat_member) {
      const event = update.my_chat_member;
      if (event.chat.type !== 'group' && event.chat.type !== 'supergroup')
        return null;
      const active = (status: string) =>
        status === 'member' || status === 'administrator';
      const wasActive = active(event.old_chat_member.status);
      const isActive = active(event.new_chat_member.status);
      const promoted = event.new_chat_member.status === 'administrator';
      if (wasActive === isActive && !promoted) return null;
      return {
        channel: 'telegram',
        channelUserId: String(event.chat.id),
        chatType: event.chat.type,
        senderId: String(event.from.id),
        senderName: event.from.first_name,
        channelMessageId: `member:${update.update_id}`,
        receivedAt: new Date(event.date * 1000),
        botMembership: promoted ? 'promoted' : isActive ? 'joined' : 'left',
        raw: null,
      };
    }
    if (update.callback_query) {
      const query = update.callback_query;
      void this.api.answerCallbackQuery(query.id).catch(() => undefined);

      if (!query.message || !query.data) {
        return null;
      }
      if (!['private', 'group', 'supergroup'].includes(query.message.chat.type))
        return null;

      return {
        channel: 'telegram',
        channelUserId: String(query.message.chat.id),
        chatType:
          query.message.chat.type === 'group' ||
          query.message.chat.type === 'supergroup'
            ? query.message.chat.type
            : 'private',
        senderId: String(query.from.id),
        ...(query.from.username && { channelUsername: query.from.username }),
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
    if (!['private', 'group', 'supergroup'].includes(message.chat.type))
      return null;

    if (message.migrate_to_chat_id || message.migrate_from_chat_id) {
      const from = message.migrate_from_chat_id ?? message.chat.id;
      const to = message.migrate_to_chat_id ?? message.chat.id;
      return {
        channel: 'telegram',
        channelUserId: String(message.chat.id),
        chatType: message.chat.type === 'supergroup' ? 'supergroup' : 'group',
        channelMessageId: String(message.message_id),
        receivedAt: new Date(message.date * 1000),
        groupMigration: { from: String(from), to: String(to) },
        raw: null,
      };
    }

    const media = this.mediaFrom(message);

    if (!message.text && !message.caption && media.length === 0) {
      return null;
    }

    return {
      channel: 'telegram',
      channelUserId: String(message.chat.id),
      chatType:
        message.chat.type === 'group' || message.chat.type === 'supergroup'
          ? message.chat.type
          : 'private',
      ...(message.from && { senderId: String(message.from.id) }),
      ...(message.from && { senderName: message.from.first_name }),
      ...(message.chat.type !== 'private' && {
        addressedToBot: groupMessageAddressesBot(
          message,
          this.botId,
          this.botUsername,
        ),
      }),
      ...(message.from?.username && {
        channelUsername: message.from.username,
      }),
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
        ...(voice.file_name && { fileName: voice.file_name }),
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
