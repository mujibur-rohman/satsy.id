import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { User } from '../../database/entities/index.js';
import type { AttachmentsRepository } from '../attachments/attachments.repository.js';
import type { FoldersService } from '../attachments/folders.service.js';
import type { MemoriesService } from '../memories/memories.service.js';
import { AgentService } from './agent.service.js';
import type { ResponsesClient } from './responses-client.js';
import { SaveLinkTool } from './tools/save-link.tool.js';

const user = { id: 'user-1', locale: 'id-ID', timezone: 'Asia/Jakarta' } as User;
const now = new Date('2026-09-24T00:00:00Z');

function setup() {
  const attachments = {
    forMessage: vi.fn().mockResolvedValue([]),
    create: vi.fn().mockResolvedValue({ id: 'link-1' }),
  };
  const folders = { systemFolderId: vi.fn().mockResolvedValue('folder-1') };
  const tool = new SaveLinkTool(
    attachments as unknown as AttachmentsRepository,
    folders as unknown as FoldersService,
  );
  const client = { isConfigured: true, create: vi.fn() };
  const agent = new AgentService(
    client as unknown as ResponsesClient,
    [tool],
    { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'off' }) } as unknown as ConfigService,
  );
  return { agent, attachments, folders, client, tool };
}

describe('link description before storage', () => {
  it('asks first, then saves the URL with the user description', async () => {
    const { agent, attachments, client } = setup();
    const first = await agent.respond({ user, preference: null, now, text: 'https://example.com/post', messageId: 'message-1' });
    expect(first.text).toContain('Link ini tentang apa?');
    expect(first.conversationState?.pendingLink).toBe('https://example.com/post');
    expect(attachments.create).not.toHaveBeenCalled();
    expect(client.create).not.toHaveBeenCalled();

    const second = await agent.respond({
      user, preference: null, now, text: 'Artikel tips budgeting anak kos',
      messageId: 'message-2', conversationState: first.conversationState,
    });
    expect(second.text).toBe('*🔗 Link tersimpan*\n\nhttps://example.com/post\n📝 Isi: Artikel tips budgeting anak kos');
    expect(second.conversationState?.pendingLink).toBeUndefined();
    expect(attachments.create).toHaveBeenCalledWith('user-1', expect.objectContaining({
      folderId: 'folder-1', channelMediaId: 'https://example.com/post',
      sourceMessageId: 'message-2', mimeType: 'text/uri-list',
      description: 'Artikel tips budgeting anak kos',
    }));
  });

  it.each(['batal', 'jangan simpan dulu'])('leaves the link unsaved when the user says %s', async (cancel) => {
    const { agent, attachments } = setup();
    const first = await agent.respond({ user, preference: null, now, text: 'https://example.com', messageId: 'message-1' });
    const second = await agent.respond({ user, preference: null, now, text: cancel,
      messageId: 'message-2', conversationState: first.conversationState });
    expect(second.text).toBe('Oke, linknya tidak aku simpan.');
    expect(second.conversationState?.pendingLink).toBeUndefined();
    expect(attachments.create).not.toHaveBeenCalled();
  });

  it('saves a URL and description combined in one chat burst', async () => {
    const { agent, attachments } = setup();
    const reply = await agent.respond({ user, preference: null, now,
      text: 'https://example.com/post\nArtikel tips budgeting anak kos', messageId: 'message-1' });
    expect(reply.text).toBe('*🔗 Link tersimpan*\n\nhttps://example.com/post\n📝 Isi: Artikel tips budgeting anak kos');
    expect(attachments.create).toHaveBeenCalledWith('user-1', expect.objectContaining({
      channelMediaId: 'https://example.com/post',
      description: 'Artikel tips budgeting anak kos',
    }));
  });

  it('keeps asking for an explanation when the reply only says to save', async () => {
    const { agent, attachments } = setup();
    const first = await agent.respond({ user, preference: null, now,
      text: 'https://example.com', messageId: 'message-1' });
    const second = await agent.respond({ user, preference: null, now, text: 'simpan aja',
      messageId: 'message-2', conversationState: first.conversationState });
    expect(second.text).toBe('Penjelasan singkat untuk link ini apa?');
    expect(second.conversationState?.pendingLink).toBe('https://example.com/');
    expect(attachments.create).not.toHaveBeenCalled();
  });

  it('requires the pending URL authorization before a save tool can write', async () => {
    const { tool, attachments } = setup();
    const result = JSON.parse(await tool.run({ url: 'https://example.com/', description: 'test' },
      { user, now, messageId: 'message-1' }));
    expect(result.ok).toBe(false);
    expect(attachments.create).not.toHaveBeenCalled();
  });
});
