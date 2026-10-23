import { ChannelUnavailableError } from '../channel-adapter.js';

const BASE_URL = 'https://api.telegram.org';

export interface TelegramUser {
  id: number;
  is_bot: boolean;
  first_name: string;
  username?: string;
}

export interface TelegramFile {
  file_id: string;
  file_unique_id: string;
  file_size?: number;
  file_path?: string;
  mime_type?: string;
  file_name?: string;
  /** Seconds, on voice and audio. */
  duration?: number;
}

export interface TelegramMessage {
  message_id: number;
  from?: TelegramUser;
  chat: { id: number; type: string };
  date: number;
  text?: string;
  caption?: string;
  photo?: TelegramFile[];
  voice?: TelegramFile;
  audio?: TelegramFile;
  video?: TelegramFile;
  document?: TelegramFile;
  reply_to_message?: { message_id: number; from?: TelegramUser };
  entities?: { type: string; offset: number; length: number; user?: TelegramUser }[];
  caption_entities?: { type: string; offset: number; length: number; user?: TelegramUser }[];
  new_chat_members?: TelegramUser[];
  left_chat_member?: TelegramUser;
  migrate_to_chat_id?: number;
  migrate_from_chat_id?: number;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  edited_message?: TelegramMessage;
  callback_query?: {
    id: string;
    from: TelegramUser;
    message?: TelegramMessage;
    data?: string;
  };
  my_chat_member?: {
    chat: { id: number; type: string };
    from: TelegramUser;
    date: number;
    old_chat_member: { status: string; user: TelegramUser };
    new_chat_member: { status: string; user: TelegramUser };
  };
}

interface TelegramResponse<T> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

/**
 * The Bot API over plain `fetch`. No client library: the surface satsy uses is
 * four endpoints, and a library would put its own types on the wrong side of
 * the adapter boundary.
 */
export class TelegramApi {
  private readonly baseUrl: string;

  constructor(private readonly token: string, baseUrl = BASE_URL) {
    this.baseUrl = baseUrl.replace(/\/+$/, '');
  }

  getMe(signal?: AbortSignal): Promise<TelegramUser> {
    return this.call<TelegramUser>('getMe', {}, signal);
  }

  getChatAdministrators(chatId: string): Promise<{ status: string; user: TelegramUser }[]> {
    return this.call('getChatAdministrators', { chat_id: chatId });
  }

  getChat(chatId: string): Promise<{ title?: string }> {
    return this.call('getChat', { chat_id: chatId });
  }

  leaveChat(chatId: string): Promise<boolean> {
    return this.call('leaveChat', { chat_id: chatId });
  }

  /**
   * Long polling. `timeout` is seconds Telegram holds the request open when
   * there is nothing to send — the connection stays idle rather than the
   * client hammering the endpoint.
   */
  getUpdates(
    offset: number,
    timeoutSeconds: number,
    signal?: AbortSignal,
  ): Promise<TelegramUpdate[]> {
    return this.call<TelegramUpdate[]>(
      'getUpdates',
      {
        offset,
        timeout: timeoutSeconds,
        allowed_updates: ['message', 'callback_query', 'my_chat_member'],
      },
      signal,
    );
  }

  sendMessage(payload: {
    chat_id: string;
    text: string;
    reply_markup?: unknown;
    parse_mode?: 'MarkdownV2' | 'HTML';
    link_preview_options?: { is_disabled: boolean };
  }): Promise<TelegramMessage> {
    return this.call<TelegramMessage>('sendMessage', payload);
  }

  sendDocument(
    chatId: string,
    data: Buffer,
    filename: string,
  ): Promise<TelegramMessage> {
    const form = new FormData();
    form.set('chat_id', chatId);
    form.set('document', new Blob([new Uint8Array(data)]), filename);
    return this.call<TelegramMessage>('sendDocument', form);
  }

  answerCallbackQuery(callbackQueryId: string): Promise<boolean> {
    return this.call<boolean>('answerCallbackQuery', {
      callback_query_id: callbackQueryId,
    });
  }

  sendChatAction(chatId: string, action: 'typing'): Promise<unknown> {
    return this.call('sendChatAction', { chat_id: chatId, action });
  }

  getFile(fileId: string): Promise<TelegramFile> {
    return this.call<TelegramFile>('getFile', { file_id: fileId });
  }

  async downloadFile(filePath: string): Promise<Buffer> {
    const response = await fetch(
      `${this.baseUrl}/file/bot${this.token}/${filePath}`,
    );

    if (!response.ok) {
      throw new ChannelUnavailableError(
        'telegram',
        `File download failed: ${response.status}`,
      );
    }

    return Buffer.from(await response.arrayBuffer());
  }

  private async call<T>(
    method: string,
    payload: unknown,
    signal?: AbortSignal,
  ): Promise<T> {
    let response: Response;

    try {
      response = await fetch(`${this.baseUrl}/bot${this.token}/${method}`, {
        method: 'POST',
        ...(payload instanceof FormData
          ? {}
          : { headers: { 'content-type': 'application/json' } }),
        body: payload instanceof FormData ? payload : JSON.stringify(payload),
        signal,
      });
    } catch (error) {
      // A network failure is the channel being unavailable, not a bug in the
      // caller — the difference decides whether a retry makes sense.
      throw new ChannelUnavailableError(
        'telegram',
        `${method} failed: ${String(error)}`,
      );
    }

    const body = (await response.json()) as TelegramResponse<T>;

    if (!body.ok || body.result === undefined) {
      throw new ChannelUnavailableError(
        'telegram',
        `${method} rejected (${body.error_code ?? response.status}): ${body.description ?? 'unknown'}`,
      );
    }

    return body.result;
  }
}
