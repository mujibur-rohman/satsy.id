import type { Channel } from '../../common/types/channel.type.js';

/**
 * The contract of 02-arsitektur-teknis.md §3.1. Adapters are the only part of
 * the system that knows about Telegram or WhatsApp; everything past this file
 * sees neutral types.
 *
 * The point is not tidiness. 01-spesifikasi-produk.md §6 accepts that the
 * unofficial WhatsApp path may have to be swapped for the official API at
 * short notice, and this boundary is what keeps that from rewriting the rest
 * of the product.
 */
export interface MediaRef {
  /** Opaque to everything but the adapter that produced it. */
  id: string;
  kind: 'image' | 'audio' | 'video' | 'document';
  mimeType?: string;
  sizeBytes?: number;
  fileName?: string;
  /** Audio only, and only when the channel says. Checked against the length cap. */
  durationSeconds?: number;
}

export interface InboundMessage {
  channel: Channel;
  /** Telegram chat id, or WhatsApp JID. */
  channelUserId: string;
  /** Telegram group identities must never be redeemed as private accounts. */
  chatType?: 'private' | 'group' | 'supergroup';
  senderId?: string;
  senderName?: string;
  /** True for service events where the bot itself was added or removed. */
  botMembership?: 'joined' | 'left' | 'promoted';
  groupMigration?: { from: string; to: string };
  /** The bot was explicitly mentioned, or the sender replied to its message. */
  addressedToBot?: boolean;
  /** Public handle supplied by a channel, currently the Telegram username. */
  channelUsername?: string;
  channelMessageId: string;
  receivedAt: Date;
  text?: string;
  media?: MediaRef[];
  replyToMessageId?: string;
  /** Kept for debugging. Nothing outside the adapter may read it. */
  raw: unknown;
}

export interface QuickAction {
  /** What the user sees. */
  label: string;
  /** What comes back when they pick it. */
  value: string;
}

export interface OutboundMedia {
  kind: 'image' | 'audio' | 'document';
  data: Buffer;
  mimeType?: string;
  fileName: string;
  caption?: string;
}

export interface OutboundMessage {
  text: string;
  /** Each adapter renders these with whatever the channel actually supports. */
  buttons?: QuickAction[];
  media?: OutboundMedia;
  /**
   * Sends the bot's own number as a contact card, saved under `name`. Only the
   * WhatsApp adapter renders it: there the bot is a phone number worth saving.
   * Sent instead of `text`, so put any words in a message of their own.
   */
  ownContactCard?: { name: string };
  /**
   * Required, not optional. A worker can die after sending and before marking
   * the job done; without this key the retry sends the same reminder twice.
   */
  idempotencyKey: string;
}

export interface SendResult {
  channelMessageId: string;
  /** True when the key had already been sent and nothing new left the process. */
  deduplicated: boolean;
}

export interface ChannelHealth {
  channel: Channel;
  connected: boolean;
  detail?: string;
}

export class ChannelUnavailableError extends Error {
  constructor(
    readonly channel: Channel,
    message: string,
  ) {
    super(message);
    this.name = 'ChannelUnavailableError';
  }
}

export interface ChannelAdapter {
  readonly channel: Channel;

  /** Begins receiving. Calls `onMessage` once per inbound message. */
  start(onMessage: (message: InboundMessage) => Promise<void>): Promise<void>;

  stop(): Promise<void>;

  /** Throws ChannelUnavailableError when the channel is down. */
  send(to: string, message: OutboundMessage): Promise<SendResult>;

  fetchMedia(ref: MediaRef): Promise<Buffer>;

  /**
   * Shows the user that something is happening, without saying anything.
   *
   * 02-arsitektur-teknis.md §5 asks for this when ingestion runs past three
   * seconds: reading a voice note takes longer than answering a typed message,
   * and silence in a chat reads as broken rather than busy.
   */
  typing(to: string): Promise<void>;

  health(): Promise<ChannelHealth>;
}
