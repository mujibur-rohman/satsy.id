import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { WAHA_QUEUE } from '../../queue/queue.module.js';
import {
  ChannelUnavailableError,
  type ChannelAdapter,
  type InboundMessage,
  type MediaRef,
  type OutboundMessage,
  type SendResult,
} from '../channel-adapter.js';
import { WahaApi } from './waha-api.js';
import { WhatsAppPacer } from './whatsapp-pacer.service.js';
import { formatWhatsAppText } from './whatsapp-format.js';

export function verifyWahaSignature(
  body: Buffer,
  signature: string | undefined,
  algorithm: string | undefined,
  key: string | undefined,
): boolean {
  if (
    !key ||
    algorithm !== 'sha512' ||
    !signature ||
    !/^[a-f\d]{128}$/i.test(signature)
  )
    return false;
  return timingSafeEqual(
    createHmac('sha512', key).update(body).digest(),
    Buffer.from(signature, 'hex'),
  );
}

@Injectable()
export class WahaAdapter implements ChannelAdapter {
  readonly channel = 'whatsapp' as const;
  private readonly logger = new Logger(WahaAdapter.name);
  private server?: Server;
  private readonly sends = new Map<string, Promise<SendResult>>();
  constructor(
    private readonly api: WahaApi,
    @InjectQueue(WAHA_QUEUE) private readonly inbox: Queue,
    private readonly pacer: WhatsAppPacer,
  ) {}

  async start(
    _onMessage: (message: InboundMessage) => Promise<void>,
  ): Promise<void> {
    if (this.server) return;
    if (!this.api.configured || !this.api.config.wahaHookHmacKey)
      throw new ChannelUnavailableError(
        'whatsapp',
        'WAHA credentials are missing',
      );
    // Only this one internal route is exposed, not the REST application's
    // account controllers. AI work runs in workers after durable enqueue.
    const server = createServer(async (req, res) => {
      if (req.method !== 'POST' || req.url !== '/webhooks/waha') {
        res.writeHead(404).end();
        return;
      }
      try {
        const parts: Buffer[] = [];
        let size = 0;
        for await (const part of req) {
          size += part.length;
          if (size > 1024 * 1024) {
            res.writeHead(413).end();
            return;
          }
          parts.push(Buffer.from(part));
        }
        const body = Buffer.concat(parts);
        const header = (name: string) =>
          typeof req.headers[name] === 'string'
            ? (req.headers[name] as string)
            : undefined;
        if (
          !verifyWahaSignature(
            body,
            header('x-webhook-hmac'),
            header('x-webhook-hmac-algorithm'),
            this.api.config.wahaHookHmacKey,
          )
        ) {
          res.writeHead(401).end();
          return;
        }
        let event: unknown;
        try {
          event = JSON.parse(body.toString('utf8'));
        } catch {
          res.writeHead(400).end();
          return;
        }
        const inbound = this.normalise(event);
        if (inbound) {
          const jobId = createHash('sha256')
            .update(
              `${this.api.session}:${inbound.channelUserId}:${inbound.channelMessageId}`,
            )
            .digest('hex');
          let timer: ReturnType<typeof setTimeout> | undefined;
          try {
            await Promise.race([
              this.inbox.add('waha.message', inbound, {
                jobId,
                attempts: 10,
                removeOnComplete: { age: 86400 },
                removeOnFail: { age: 7 * 86400 },
              }),
              new Promise((_, reject) => {
                timer = setTimeout(
                  () => reject(new Error('Queue unavailable')),
                  3000,
                );
              }),
            ]);
          } finally {
            clearTimeout(timer);
          }
        }
        res.writeHead(202).end();
      } catch {
        res.writeHead(503).end();
      }
    });
    server.requestTimeout = 10000;
    server.headersTimeout = 10000;
    await new Promise<void>((resolve, reject) => {
      server.once('error', reject);
      server.listen(
        this.api.config.gatewayPort ?? 3101,
        this.api.config.gatewayHost ?? '0.0.0.0',
        () => {
          server.removeListener('error', reject);
          resolve();
        },
      );
    });
    this.server = server;
  }

  async stop(): Promise<void> {
    const server = this.server;
    this.server = undefined;
    if (server)
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeIdleConnections();
      });
  }

  async send(to: string, message: OutboundMessage): Promise<SendResult> {
    if (!/^\d+@(c\.us|lid|g\.us)$/.test(to))
      throw new ChannelUnavailableError('whatsapp', 'Invalid WhatsApp chat ID');
    const key = `${this.api.session}:${to}:${message.idempotencyKey}`;
    const receiptKey = `waha:sent:${createHash('sha256').update(key).digest('hex')}`;
    const redis = await this.inbox.getBackend().client;
    // A worker restart must not repeat a message already accepted by WAHA.
    const receipt = await redis.get(receiptKey);
    if (receipt)
      return { ...(JSON.parse(receipt) as SendResult), deduplicated: true };
    let operation = this.sends.get(key);
    const duplicate = !!operation;
    if (!operation) {
      operation = this.sendOnce(to, message).catch((error) => {
        this.sends.delete(key);
        throw error;
      });
      this.sends.set(key, operation);
    }
    const result = await operation;
    // If storing the receipt fails, retain the successful promise in memory:
    // retry persistence without sending the WhatsApp message again.
    await redis.set(receiptKey, JSON.stringify(result), { EX: 30 * 86400 });
    if (this.sends.size > 2000)
      this.sends.delete(this.sends.keys().next().value!);
    return { ...result, deduplicated: duplicate };
  }

  /** The bot's own number in digits only, from the live session or config. */
  private async ownNumber(): Promise<string | undefined> {
    const me = await this.api.getMe().catch(() => null);
    const live = /^(\d+)@(c\.us|s\.whatsapp\.net)$/.exec(me?.id ?? '')?.[1];
    return live || this.api.config.whatsappPoolNumber?.replace(/\D/g, '') || undefined;
  }

  private async sendOnce(
    to: string,
    message: OutboundMessage,
  ): Promise<SendResult> {
    // Placed here rather than in `send()` on purpose: `send()` short-circuits
    // on a stored receipt, so pacing there would hold back messages that are
    // never handed to WhatsApp at all. This is the real egress.
    await this.pacer.pace(this.api.session);
    let id = '';
    if (message.ownContactCard) {
      const number = await this.ownNumber();
      if (!number) {
        this.logger.warn('Skipped a contact card: the bot number is unknown');
        return { channelMessageId: '', deduplicated: false };
      }
      const sent = await this.api.request<unknown>('/api/sendContactVcard', {
        session: this.api.session,
        chatId: to,
        contacts: [
          {
            fullName: message.ownContactCard.name,
            organization: '',
            phoneNumber: `+${number}`,
            whatsappId: number,
          },
        ],
      });
      id = wahaMessageId(sent) ?? '';
    } else if (message.media) {
      const sent = await this.api.request<unknown>('/api/sendFile', {
        session: this.api.session,
        chatId: to,
        file: {
          mimetype: message.media.mimeType || 'application/octet-stream',
          filename: message.media.fileName,
          data: message.media.data.toString('base64'),
        },
        caption: formatWhatsAppText(
          message.text || message.media.caption || '',
        ),
      });
      id = wahaMessageId(sent) ?? '';
    } else {
      // Native interactive buttons differ between engines. Text commands keep
      // the same existing action parser available on every WAHA engine.
      const actions = message.buttons
        ?.map((button) => `${button.label}: ${button.value}`)
        .join('\n');
      const sent = await this.api.request<unknown>('/api/sendText', {
        session: this.api.session,
        chatId: to,
        text:
          formatWhatsAppText(message.text) + (actions ? `\n\n${actions}` : ''),
        linkPreview: false,
      });
      id = wahaMessageId(sent) ?? '';
    }
    if (!id)
      this.logger.warn(
        'WAHA accepted a send without a recognized message ID; recording receipt without resending',
      );
    return { channelMessageId: id, deduplicated: false };
  }

  async typing(to: string): Promise<void> {
    await this.api.request('/api/startTyping', {
      session: this.api.session,
      chatId: to,
    });
  }
  fetchMedia(ref: MediaRef): Promise<Buffer> {
    return this.api.download(ref.id);
  }
  async health() {
    try {
      const session = await this.api.request<{ status: string }>(
        `/api/sessions/${encodeURIComponent(this.api.session)}`,
      );
      return {
        channel: this.channel,
        connected: session.status === 'WORKING',
        detail: session.status,
      };
    } catch {
      return {
        channel: this.channel,
        connected: false,
        detail: 'WAHA unavailable',
      };
    }
  }

  normalise(raw: unknown): InboundMessage | null {
    if (!raw || typeof raw !== 'object') return null;
    const event = raw as {
      event?: string;
      session?: string;
      me?: { id?: string };
      payload?: Record<string, unknown>;
    };
    if (event.session !== this.api.session) return null;
    if (event.event === 'group.v2.join' || event.event === 'group.v2.leave') {
      const group = event.payload?.group as { id?: unknown } | undefined;
      if (typeof group?.id !== 'string' || !/^\d+@g\.us$/.test(group.id))
        return null;
      return {
        channel: 'whatsapp',
        chatType: 'group',
        channelUserId: group.id,
        channelMessageId: `${event.event}:${String(event.payload?.timestamp ?? '')}`,
        receivedAt: new Date(),
        botMembership: event.event === 'group.v2.join' ? 'joined' : 'left',
        raw: null,
      };
    }
    if (!['message', 'message.any'].includes(event.event ?? '')) return null;
    const p = event.payload;
    if (
      !p ||
      p.fromMe !== false ||
      typeof p.from !== 'string' ||
      typeof p.id !== 'string' ||
      !p.id
    )
      return null;
    const from = p.from.replace(/@s\.whatsapp\.net$/, '@c.us');
    const group = /^\d+@g\.us$/.test(from);
    if (!group && !/^\d+@(c\.us|lid)$/.test(from)) return null;
    const sender =
      typeof p.participant === 'string'
        ? p.participant.replace(/@s\.whatsapp\.net$/, '@c.us')
        : '';
    if (group && !/^\d+@(c\.us|lid)$/.test(sender)) return null;
    const media: MediaRef[] = [];
    const file = p.media as
      { url?: string; mimetype?: string; filename?: string } | undefined;
    if (p.hasMedia === true) {
      const mime =
        typeof file?.mimetype === 'string' ? file.mimetype : undefined;
      media.push({
        id: typeof file?.url === 'string' ? file.url : '',
        kind: mime?.startsWith('image/')
          ? 'image'
          : mime?.startsWith('audio/')
            ? 'audio'
            : mime?.startsWith('video/')
              ? 'video'
              : 'document',
        mimeType: mime,
        fileName:
          typeof file?.filename === 'string' ? file.filename : undefined,
      });
    }
    const text = typeof p.body === 'string' ? p.body : undefined;
    const me = event.me?.id?.replace(/@s\.whatsapp\.net$/, '@c.us');
    const number =
      me?.split('@')[0] ??
      this.api.config.whatsappPoolNumber?.replace(/\D/g, '');
    const reply = p.replyTo as
      { id?: string; participant?: string } | undefined;
    const mentions = Array.isArray(p.mentions) ? p.mentions : [];
    const addressed =
      group &&
      !!text &&
      (/^\/satsy(?:\s|$)/i.test(text.trim()) ||
        (!!number && new RegExp(`(^|\\s)@${number}(?=\\s|$)`).test(text)) ||
        (!!me && mentions.includes(me)) ||
        (typeof reply?.id === 'string' &&
          reply.id.startsWith(`true_${from}_`)) ||
        (!!me && reply?.participant === me));
    const activation =
      group && /^\/sambunggrup(?:\s|$)/i.test(text?.trim() ?? '');
    if (group && !addressed && !activation) return null;
    if (!text && !media.length) return null;
    const timestamp =
      typeof p.timestamp === 'number'
        ? new Date(p.timestamp * 1000)
        : new Date();
    if (!Number.isFinite(timestamp.getTime())) return null;
    return {
      channel: 'whatsapp',
      channelUserId: from,
      chatType: group ? 'group' : 'private',
      ...(group
        ? {
            senderId: sender,
            addressedToBot: addressed,
          }
        : {}),
      channelMessageId: p.id,
      receivedAt: timestamp,
      text,
      ...(media.length ? { media } : {}),
      ...(typeof reply?.id === 'string' ? { replyToMessageId: reply.id } : {}),
      raw: null,
    };
  }
}

/** NOWEB returns a Baileys key; WEBJS may return a serialized ID object. */
export function wahaMessageId(response: unknown): string | null {
  if (!response || typeof response !== 'object') return null;
  const value = response as {
    id?: unknown;
    key?: { id?: unknown; remoteJid?: unknown; fromMe?: unknown };
  };
  if (typeof value.id === 'string' && value.id) return value.id;
  if (value.id && typeof value.id === 'object' && '_serialized' in value.id) {
    const serialized = (value.id as { _serialized: unknown })._serialized;
    if (typeof serialized === 'string' && serialized) return serialized;
  }
  if (typeof value.key?.id === 'string' && value.key.id) {
    const jid = value.key.remoteJid;
    if (typeof jid === 'string' && typeof value.key.fromMe === 'boolean') {
      return `${value.key.fromMe}_${jid.replace(/@s\.whatsapp\.net$/, '@c.us')}_${value.key.id}`;
    }
    return value.key.id;
  }
  return null;
}
