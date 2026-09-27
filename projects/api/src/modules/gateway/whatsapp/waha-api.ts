import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { ChannelsConfig } from '../../../config/configuration.js';
import { ChannelUnavailableError } from '../channel-adapter.js';

@Injectable()
export class WahaApi {
  readonly config: ChannelsConfig;
  constructor(config: ConfigService) {
    this.config = config.getOrThrow<ChannelsConfig>('channels');
  }
  get session(): string {
    return this.config.wahaSession ?? 'default';
  }
  get configured(): boolean {
    return !!this.config.wahaApiKey;
  }

  getMe(): Promise<{ id: string; pushName?: string } | null> {
    return this.request(`/api/sessions/${encodeURIComponent(this.session)}/me`);
  }

  groupParticipants(groupId: string): Promise<{ id: string; role: string }[]> {
    return this.request(
      `/api/${encodeURIComponent(this.session)}/groups/${encodeURIComponent(groupId)}/participants/v2`,
    );
  }

  phoneNumberForLid(lid: string): Promise<{ lid: string; pn: string | null }> {
    return this.request(
      `/api/${encodeURIComponent(this.session)}/lids/${encodeURIComponent(lid)}`,
    );
  }

  lidForPhoneNumber(
    phoneNumber: string,
  ): Promise<{ lid: string | null; pn: string }> {
    return this.request(
      `/api/${encodeURIComponent(this.session)}/lids/pn/${encodeURIComponent(phoneNumber)}`,
    );
  }

  group(groupId: string): Promise<{ id: string; subject?: string }> {
    return this.request(
      `/api/${encodeURIComponent(this.session)}/groups/${encodeURIComponent(groupId)}`,
    );
  }

  leaveGroup(groupId: string): Promise<unknown> {
    return this.request(
      `/api/${encodeURIComponent(this.session)}/groups/${encodeURIComponent(groupId)}/leave`,
      {},
    );
  }

  async request<T>(path: string, body?: unknown): Promise<T> {
    const response = await this.fetch(path, body);
    return response.json() as Promise<T>;
  }

  async download(id: string): Promise<Buffer> {
    // Webhook URLs often use the container's localhost. Only use their file
    // path; never send our API key to an origin supplied by a message.
    const url = new URL(id, this.config.wahaUrl ?? 'http://localhost:3200');
    if (!url.pathname.startsWith('/api/files/')) {
      throw new ChannelUnavailableError('whatsapp', 'Invalid WAHA media path');
    }
    const response = await this.fetch(url.pathname);
    const limit = 25 * 1024 * 1024;
    if (Number(response.headers.get('content-length')) > limit) {
      await response.body?.cancel();
      throw new ChannelUnavailableError('whatsapp', 'WAHA media exceeds 25 MB');
    }
    const chunks: Buffer[] = [];
    let size = 0;
    if (!response.body)
      throw new ChannelUnavailableError('whatsapp', 'Empty media response');
    for await (const chunk of response.body) {
      size += chunk.length;
      if (size > limit)
        throw new ChannelUnavailableError(
          'whatsapp',
          'WAHA media exceeds 25 MB',
        );
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  private async fetch(path: string, body?: unknown): Promise<Response> {
    if (!this.configured)
      throw new ChannelUnavailableError(
        'whatsapp',
        'WAHA_API_KEY is not configured',
      );
    try {
      const response = await fetch(
        new URL(path, this.config.wahaUrl ?? 'http://localhost:3200'),
        {
          method: body === undefined ? 'GET' : 'POST',
          headers: {
            'X-Api-Key': this.config.wahaApiKey!,
            'Content-Type': 'application/json',
          },
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
          signal: AbortSignal.timeout(15000),
          redirect: 'error',
        },
      );
      if (!response.ok) throw new Error(`WAHA HTTP ${response.status}`);
      return response;
    } catch (error) {
      // Do not log upstream bodies or request headers (phone numbers/API keys).
      throw new ChannelUnavailableError(
        'whatsapp',
        error instanceof Error && error.message.startsWith('WAHA HTTP')
          ? error.message
          : 'WAHA request failed',
      );
    }
  }
}
