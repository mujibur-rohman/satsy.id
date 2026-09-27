import type { TelegramApi, TelegramUpdate } from './telegram-api.js';
import {
  TelegramAdapter,
  groupMessageAddressesBot,
  telegramTextChunks,
} from './telegram.adapter.js';

const sent: { chatId: string; payload: Record<string, unknown> }[] = [];

const api = {
  sendMessage: async (payload: { chat_id: string }) => {
    sent.push({ chatId: payload.chat_id, payload });

    return { message_id: 42, chat: { id: 1, type: 'private' }, date: 0 };
  },
  answerCallbackQuery: async () => true,
} as unknown as TelegramApi;

const adapter = new TelegramAdapter(api);

const textUpdate = (text: string): TelegramUpdate => ({
  update_id: 1,
  message: {
    message_id: 7,
    from: {
      id: 99,
      is_bot: false,
      first_name: 'Rina',
      username: 'rina_satsy',
    },
    chat: { id: 12345, type: 'private' },
    date: 1_788_000_000,
    text,
  },
});

describe('TelegramAdapter', () => {
  beforeEach(() => {
    sent.length = 0;
  });

  describe('normalising updates', () => {
    it('turns a text message into a neutral inbound message', () => {
      const inbound = adapter.normalise(
        textUpdate('ingetin besok jam 9 meeting'),
      );

      expect(inbound).toMatchObject({
        channel: 'telegram',
        channelUserId: '12345',
        channelUsername: 'rina_satsy',
        channelMessageId: '7',
        text: 'ingetin besok jam 9 meeting',
      });
      expect(inbound?.receivedAt.toISOString()).toBe(
        new Date(1_788_000_000_000).toISOString(),
      );
    });

    it('ignores messages from other bots', () => {
      const update = textUpdate('halo');
      update.message!.from!.is_bot = true;

      expect(adapter.normalise(update)).toBeNull();
    });
    it('keeps group and sender identities separate', () => {
      const update = textUpdate('/start SATSY-7K2M');
      update.message!.chat = { id: -100123, type: 'supergroup' };
      expect(adapter.normalise(update)).toMatchObject({
        channelUserId: '-100123',
        chatType: 'supergroup',
        senderId: '99',
      });
    });

    it('normalizes the bot joining a group without treating it as an account message', () => {
      const inbound = adapter.normalise({
        update_id: 88,
        my_chat_member: {
          chat: { id: -100123, type: 'supergroup' },
          from: { id: 99, is_bot: false, first_name: 'Rina' },
          date: 1_788_000_000,
          old_chat_member: {
            status: 'left',
            user: { id: 1, is_bot: true, first_name: 'Satsy' },
          },
          new_chat_member: {
            status: 'member',
            user: { id: 1, is_bot: true, first_name: 'Satsy' },
          },
        },
      });
      expect(inbound).toMatchObject({
        chatType: 'supergroup',
        channelUserId: '-100123',
        senderId: '99',
        botMembership: 'joined',
      });
      expect(inbound?.text).toBeUndefined();
    });

    it('reports a bot promotion so the group can be closed', () => {
      const inbound = adapter.normalise({
        update_id: 89,
        my_chat_member: {
          chat: { id: -100123, type: 'supergroup' },
          from: { id: 99, is_bot: false, first_name: 'Rina' },
          date: 1_788_000_000,
          old_chat_member: {
            status: 'member',
            user: { id: 1, is_bot: true, first_name: 'Satsy' },
          },
          new_chat_member: {
            status: 'administrator',
            user: { id: 1, is_bot: true, first_name: 'Satsy' },
          },
        },
      });
      expect(inbound).toMatchObject({
        channelUserId: '-100123',
        botMembership: 'promoted',
      });
    });

    it('tracks Telegram group migration without entering the private gate', () => {
      const update = textUpdate('');
      update.message!.chat = { id: -123, type: 'group' };
      update.message!.migrate_to_chat_id = -100123;
      expect(adapter.normalise(update)).toMatchObject({
        groupMigration: { from: '-123', to: '-100123' },
        chatType: 'group',
      });
    });

    it('does not classify a channel update as a private account', () => {
      const update = textUpdate('/start SATSY-7K2M');
      update.message!.chat.type = 'channel';
      expect(adapter.normalise(update)).toBeNull();
    });

    it('accepts only an exact mention entity or a reply to this bot', () => {
      const message = textUpdate('@satsy bantu').message!;
      message.chat = { id: -100123, type: 'supergroup' };
      expect(groupMessageAddressesBot(message, 1, 'satsy')).toBe(false);
      message.entities = [{ type: 'mention', offset: 0, length: 6 }];
      expect(groupMessageAddressesBot(message, 1, 'satsy')).toBe(true);
      message.text = '@satsyfake bantu';
      message.entities = [{ type: 'mention', offset: 0, length: 10 }];
      expect(groupMessageAddressesBot(message, 1, 'satsy')).toBe(false);
      message.text = 'bantu';
      message.entities = [];
      message.reply_to_message = {
        message_id: 3,
        from: { id: 1, is_bot: true, first_name: 'Satsy' },
      };
      expect(groupMessageAddressesBot(message, 1, 'satsy')).toBe(true);
    });

    it('ignores an update carrying neither text nor media', () => {
      expect(adapter.normalise({ update_id: 2 })).toBeNull();
    });

    it('takes the largest size of a photo and keeps the caption as text', () => {
      const inbound = adapter.normalise({
        update_id: 3,
        message: {
          message_id: 8,
          chat: { id: 12345, type: 'private' },
          date: 1,
          caption: 'struk listrik',
          photo: [
            { file_id: 'small', file_unique_id: 's', file_size: 100 },
            { file_id: 'large', file_unique_id: 'l', file_size: 9000 },
          ],
        },
      });

      expect(inbound?.text).toBe('struk listrik');
      expect(inbound?.media).toEqual([
        { id: 'large', kind: 'image', sizeBytes: 9000 },
      ]);
    });

    it('treats a voice note as audio', () => {
      const inbound = adapter.normalise({
        update_id: 4,
        message: {
          message_id: 9,
          chat: { id: 12345, type: 'private' },
          date: 1,
          voice: {
            file_id: 'v1',
            file_unique_id: 'v',
            mime_type: 'audio/ogg',
            file_size: 500,
          },
        },
      });

      expect(inbound?.media?.[0]).toMatchObject({
        id: 'v1',
        kind: 'audio',
        mimeType: 'audio/ogg',
      });
    });

    it('preserves the original filename of an uploaded MP3', () => {
      const inbound = adapter.normalise({
        update_id: 5,
        message: {
          message_id: 10,
          chat: { id: 12345, type: 'private' },
          date: 1,
          audio: {
            file_id: 'mp3-1',
            file_unique_id: 'mp3-unique',
            file_name: 'Gang Masjid 48.mp3',
            mime_type: 'audio/mpeg',
            file_size: 2191334,
            duration: 138,
          },
        },
      });

      expect(inbound?.media?.[0]).toMatchObject({
        kind: 'audio',
        fileName: 'Gang Masjid 48.mp3',
        mimeType: 'audio/mpeg',
      });
    });

    /** A tapped button has to arrive as an ordinary message, or every caller downstream needs a second path. */
    it('turns a button tap into a message carrying the button value', () => {
      const inbound = adapter.normalise({
        update_id: 5,
        callback_query: {
          id: 'cb-1',
          from: { id: 99, is_bot: false, first_name: 'Rina' },
          message: {
            message_id: 10,
            chat: { id: 12345, type: 'private' },
            date: 1,
          },
          data: 'done:item-1',
        },
      });

      expect(inbound).toMatchObject({
        channelUserId: '12345',
        text: 'done:item-1',
        replyToMessageId: '10',
      });
    });
  });

  it('retries persistence failures before acknowledging the polling offset', async () => {
    vi.useFakeTimers();
    const offsets: number[] = [];
    let polling: TelegramAdapter;
    const pollApi = {
      getMe: async () => ({ first_name: 'test' }),
      getUpdates: async (offset: number) => {
        offsets.push(offset);
        if (offsets.length <= 2)
          return [textUpdate('simpan'), { update_id: 2 }];
        await polling.stop();
        return [];
      },
    } as unknown as TelegramApi;
    polling = new TelegramAdapter(pollApi);
    const accept = vi
      .fn()
      .mockRejectedValueOnce(new Error('database unavailable'))
      .mockResolvedValue(undefined);
    try {
      await polling.start(accept);
      await vi.advanceTimersByTimeAsync(3000);
      expect(accept).toHaveBeenCalledTimes(2);
      expect(offsets).toEqual([0, 0, 3]);
    } finally {
      await polling.stop();
      vi.useRealTimers();
    }
  });

  it('keeps polling when the startup identity check fails', async () => {
    let polling: TelegramAdapter;
    const getUpdates = vi.fn(async () => {
      await polling.stop();
      return [];
    });
    const pollApi = {
      getMe: async () => {
        throw new Error('temporary network failure');
      },
      getUpdates,
    } as unknown as TelegramApi;
    polling = new TelegramAdapter(pollApi);

    await polling.start(vi.fn());
    await vi.waitFor(() => expect(getUpdates).toHaveBeenCalledOnce());
  });

  describe('sending', () => {
    it('renders quick actions as an inline keyboard', async () => {
      await adapter.send('12345', {
        text: '⏰ Bayar listrik',
        buttons: [
          { label: 'Selesai', value: 'done:1' },
          { label: 'Tunda 1 jam', value: 'snooze:1' },
        ],
        idempotencyKey: 'k1',
      });

      expect(sent[0].payload.reply_markup).toEqual({
        inline_keyboard: [
          [
            { text: 'Selesai', callback_data: 'done:1' },
            { text: 'Tunda 1 jam', callback_data: 'snooze:1' },
          ],
        ],
      });
    });

    /** The reason the key is required rather than optional: a retry after a crash must not resend. */
    it('sends a repeated idempotency key exactly once', async () => {
      const first = await adapter.send('12345', {
        text: 'sekali',
        idempotencyKey: 'k2',
      });
      const second = await adapter.send('12345', {
        text: 'sekali',
        idempotencyKey: 'k2',
      });

      expect(first.deduplicated).toBe(false);
      expect(second.deduplicated).toBe(true);
      expect(sent).toHaveLength(1);
    });

    it('renders Markdown as safe Telegram HTML', async () => {
      await adapter.send('12345', {
        text: 'harga **5.000** (diskon!) < 6.000 & hemat',
        idempotencyKey: 'k3',
      });

      expect(sent[0].payload.parse_mode).toBe('HTML');
      expect(sent[0].payload.text).toBe(
        'harga <b>5.000</b> (diskon!) &lt; 6.000 &amp; hemat',
      );
    });

    it('splits a long list into valid Telegram messages without losing entries', async () => {
      const text = Array.from(
        { length: 300 },
        (_, index) => `• Pengingat nomor ${index + 1} & jadwal lengkap`,
      ).join('\n');

      await adapter.send('12345', {
        text,
        buttons: [{ label: 'Selesai', value: 'done:long' }],
        idempotencyKey: 'long-list',
      });

      expect(sent.length).toBeGreaterThan(1);
      expect(
        sent.every(({ payload }) => String(payload.text).length <= 4096),
      ).toBe(true);
      expect(
        sent.slice(0, -1).every(({ payload }) => !payload.reply_markup),
      ).toBe(true);
      expect(sent.at(-1)?.payload.reply_markup).toBeDefined();
      expect(telegramTextChunks(text).join(' ').replace(/\s+/g, '')).toBe(
        text.replace(/\s+/g, ''),
      );
    });

    it('resumes a partially delivered long reply without duplicating its first part', async () => {
      const sendMessage = vi
        .fn()
        .mockResolvedValueOnce({ message_id: 1 })
        .mockRejectedValueOnce(new Error('offline'))
        .mockResolvedValue({ message_id: 2 });
      const retryingAdapter = new TelegramAdapter({
        sendMessage,
      } as unknown as TelegramApi);
      const message = {
        text: Array.from(
          { length: 300 },
          (_, index) =>
            `• Agenda ${index + 1}: isi yang cukup panjang untuk dibagi`,
        ).join('\n'),
        idempotencyKey: 'partial-list',
      };

      await expect(retryingAdapter.send('12345', message)).rejects.toThrow(
        'offline',
      );
      await retryingAdapter.send('12345', message);

      const firstPayload = sendMessage.mock.calls[0][0].text;
      expect(
        sendMessage.mock.calls.filter(
          ([payload]) => payload.text === firstPayload,
        ),
      ).toHaveLength(1);
    });
  });
});
