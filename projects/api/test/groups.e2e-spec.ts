import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { ConfigService } from '@nestjs/config';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/configure-app.js';
import { ChannelLink, User } from '../src/database/entities/index.js';
import { ResponsesClient } from '../src/modules/agent/responses-client.js';
import {
  SessionService,
  SESSION_COOKIE,
} from '../src/modules/auth/session.service.js';
import { TelegramApi } from '../src/modules/gateway/telegram/telegram-api.js';
import { WahaApi } from '../src/modules/gateway/whatsapp/waha-api.js';
import { WhatsAppPacer } from '../src/modules/gateway/whatsapp/whatsapp-pacer.service.js';
import { GroupsService } from '../src/modules/groups/groups.service.js';
import { ConversationWorker } from '../src/modules/conversations/conversation-worker.service.js';
import { ConversationsRepository } from '../src/modules/conversations/conversations.repository.js';
import { MessagesRepository } from '../src/modules/messages/messages.repository.js';
import { EnergyService } from '../src/modules/energy/energy.service.js';
import { UsersRepository } from '../src/modules/users/users.repository.js';
import { UserPreferencesRepository } from '../src/modules/users/user-preferences.repository.js';
import { ChannelLinkingService } from '../src/modules/channels/channel-linking.service.js';
import { AGENT_QUEUE, GROUPS_QUEUE } from '../src/modules/queue/queue.module.js';

describe('Max Telegram groups (e2e)', () => {
  const previousPrivacyConfirmed = process.env.TELEGRAM_GROUP_PRIVACY_CONFIRMED;
  const previousWhatsappGroupsEnabled = process.env.WHATSAPP_GROUPS_ENABLED;
  let moduleFixture: TestingModule;
  let app: INestApplication;
  let source: DataSource;
  let sessions: SessionService;
  let groups: GroupsService;
  let owner: User;
  let other: User;
  const chatId = `-${Date.now()}`;
  const otherChatId = `-${Date.now() + 1}`;
  const whatsappChatId = `${Date.now()}@g.us`;
  const activationMessageId = randomUUID();
  const newOwnerActivationMessageId = randomUUID();
  const badActivationMessageId = randomUUID();
  let groupId = '';
  let newGroupId = '';
  let reminderId = '';
  let whatsappReminderId = '';
  const workspaceTurnIds: string[] = [];
  const sent: string[] = [];
  const telegram = {
    getMe: vi.fn(async () => ({
      id: 1,
      is_bot: true,
      first_name: 'Satsy',
      username: 'satsy_test_bot',
    })),
    getChatAdministrators: vi.fn(async () => [
      { status: 'administrator', user: { id: 990001 } },
      { status: 'administrator', user: { id: 990002 } },
    ]),
    getChat: vi.fn(async () => ({ title: 'Trip bersama' })),
    sendMessage: vi.fn(async ({ text }: { text: string }) => {
      sent.push(text);
      return { message_id: sent.length };
    }),
    leaveChat: vi.fn(async () => true),
  };
  const waha = {
    session: 'default',
    getMe: vi.fn(async () => ({ id: '628999@c.us' })),
    groupParticipants: vi.fn(async () => [
      { id: '123456@lid', role: 'admin' },
      { id: '628999@c.us', role: 'participant' },
    ]),
    phoneNumberForLid: vi.fn(async () => ({
      lid: '123456@lid',
      pn: '628123@c.us',
    })),
    group: vi.fn(async () => ({ id: whatsappChatId, subject: 'Trip WA' })),
    leaveGroup: vi.fn(async () => true),
    request: vi.fn(async () => ({
      id: `true_${whatsappChatId}_${randomUUID()}`,
    })),
  };
  const model = {
    create: vi.fn(async () => ({
      text: null,
      refusal: null,
      usage: {
        inputTokens: 1,
        outputTokens: 1,
        cachedTokens: 0,
        reasoningTokens: 0,
      },
      toolCalls: [
        {
          type: 'function_call',
          call_id: 'one',
          name: 'group_action',
          arguments: JSON.stringify({
            action: 'create',
            kind: 'reminder',
            title: 'Rapat trip',
            body: null,
            due_at: new Date(Date.now() + 3600_000).toISOString(),
            target_id: null,
            reply: null,
          }),
        },
      ],
    })),
  };

  beforeAll(async () => {
    process.env.TELEGRAM_GROUP_PRIVACY_CONFIRMED = 'true';
    process.env.WHATSAPP_GROUPS_ENABLED = 'true';
    moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(TelegramApi)
      .useValue(telegram)
      .overrideProvider(WahaApi)
      .useValue(waha)
      .overrideProvider(WhatsAppPacer)
      .useValue({ pace: vi.fn(async () => null) })
      .overrideProvider(ResponsesClient)
      .useValue(model)
      .compile();
    app = moduleFixture.createNestApplication();
    configureApp(app);
    await app.init();
    source = moduleFixture.get(DataSource);
    sessions = moduleFixture.get(SessionService);
    groups = moduleFixture.get(GroupsService);
    const repo = source.getRepository(User);
    owner = await repo.save(
      repo.create({
        googleSub: `group-${randomUUID()}`,
        email: 'group-owner@example.test',
        plan: 'max',
      }),
    );
    other = await repo.save(
      repo.create({
        googleSub: `group-${randomUUID()}`,
        email: 'group-other@example.test',
        plan: 'pro',
      }),
    );
    await source.getRepository(ChannelLink).save({
      userId: owner.id,
      channel: 'telegram',
      channelUserId: '990001',
      isActive: true,
      verifiedAt: new Date(),
    });
    await source
      .getRepository(ChannelLink)
      .save({
        userId: owner.id,
        channel: 'whatsapp',
        channelUserId: '628123@c.us',
        isActive: true,
        verifiedAt: new Date(),
      });
  });

  afterAll(async () => {
    if (source) {
      for (const id of workspaceTurnIds)
        await moduleFixture.get<Queue>(getQueueToken(AGENT_QUEUE)).remove(`turn-${id}`);
      if (reminderId)
        await moduleFixture
          .get<Queue>(getQueueToken(GROUPS_QUEUE))
          .remove(`group-reminder-${reminderId}`);
      if (whatsappReminderId)
        await moduleFixture
          .get<Queue>(getQueueToken(GROUPS_QUEUE))
          .remove(`group-reminder-${whatsappReminderId}`);
      await source.query(`DELETE FROM groups WHERE channel_group_id = $1`, [
        otherChatId,
      ]);
      await source.getRepository(User).delete([owner.id, other.id]);
      await source.query(
        `DELETE FROM group_outbound WHERE idempotency_key LIKE $1 OR idempotency_key LIKE $2 OR idempotency_key LIKE $3 OR idempotency_key LIKE $4 OR idempotency_key = $5 OR idempotency_key = $6 OR idempotency_key = $7`,
        [
          `%${chatId}%`,
          `%${otherChatId}%`,
          `%${groupId}%`,
          `%${newGroupId}%`,
          `activate:${activationMessageId}`,
          `activate:${newOwnerActivationMessageId}`,
          `activate-reject:${badActivationMessageId}`,
        ],
      );
    }
    await app?.close();
    if (previousPrivacyConfirmed === undefined)
      delete process.env.TELEGRAM_GROUP_PRIVACY_CONFIRMED;
    else
      process.env.TELEGRAM_GROUP_PRIVACY_CONFIRMED = previousPrivacyConfirmed;
    if (previousWhatsappGroupsEnabled === undefined)
      delete process.env.WHATSAPP_GROUPS_ENABLED;
    else process.env.WHATSAPP_GROUPS_ENABLED = previousWhatsappGroupsEnabled;
  });

  it('activates for Max, lets a non-account member create a group reminder, and isolates private data', async () => {
    const ownerCookie = `${SESSION_COOKIE}=${sessions.mintToken(owner.id)}`;
    const otherCookie = `${SESSION_COOKIE}=${sessions.mintToken(other.id)}`;
    await request(app.getHttpServer())
      .post('/api/v1/groups/activation')
      .set('Cookie', otherCookie)
      .expect(403);
    const activation = await request(app.getHttpServer())
      .post('/api/v1/groups/activation')
      .set('Cookie', ownerCookie)
      .expect(201);
    expect(activation.body.code).toMatch(/^[A-F0-9]{12}$/);

    await groups.handle({
      channel: 'telegram',
      chatType: 'supergroup',
      channelUserId: chatId,
      senderId: '990001',
      channelMessageId: 'join',
      botMembership: 'joined',
      receivedAt: new Date(),
      raw: null,
    });
    await groups.handle({
      channel: 'telegram',
      chatType: 'supergroup',
      channelUserId: chatId,
      senderId: '990001',
      channelMessageId: activationMessageId,
      text: `/sambunggrup ${activation.body.code}`,
      receivedAt: new Date(),
      raw: null,
    });
    const listed = await request(app.getHttpServer())
      .get('/api/v1/groups')
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(listed.body).toMatchObject([
      { title: 'Trip bersama', status: 'active' },
    ]);
    groupId = listed.body[0].id as string;

    const [workspace] = await source.query<{
      workspace_user_id: string;
      account_kind: string;
    }[]>(
      `SELECT g.workspace_user_id, u.account_kind FROM groups g
       JOIN users u ON u.id = g.workspace_user_id WHERE g.id = $1`,
      [groupId],
    );
    expect(workspace.account_kind).toBe('group');
    await groups.handle({
      channel: 'telegram', chatType: 'supergroup', channelUserId: chatId,
      senderId: 'not-a-customer', channelMessageId: 'workspace-route',
      text: '@satsy catat rapat tim', addressedToBot: true,
      receivedAt: new Date(), raw: null,
    });
    const [workspaceTurn] = await source.query<{ id: string; user_id: string }[]>(
      `SELECT id, user_id FROM agent_turns WHERE channel_message_id = 'workspace-route'`,
    );
    workspaceTurnIds.push(workspaceTurn.id);
    expect(workspaceTurn.user_id).toBe(workspace.workspace_user_id);
    expect(workspaceTurn.user_id).not.toBe(owner.id);

    const inbound = {
      channel: 'telegram' as const,
      chatType: 'supergroup' as const,
      channelUserId: chatId,
      senderId: 'not-a-customer',
      senderName: 'Andi',
      channelMessageId: 'create-reminder',
      text: '@satsy ingetin rapat trip nanti',
      addressedToBot: true,
      receivedAt: new Date(),
      raw: null,
    };
    await groups.process(inbound);
    await groups.process(inbound);
    expect(model.create).toHaveBeenCalledOnce();

    const ownItems = await request(app.getHttpServer())
      .get(`/api/v1/groups/${groupId}/items`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(ownItems.body).toMatchObject([
      { title: 'Rapat trip', creatorName: 'Andi' },
    ]);
    reminderId = ownItems.body[0].id;
    await request(app.getHttpServer())
      .get(`/api/v1/groups/${groupId}/items`)
      .set('Cookie', otherCookie)
      .expect(404);
    const privateItems = await request(app.getHttpServer())
      .get('/api/v1/items')
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(privateItems.body.items).toEqual([]);
    const energy = await source.query(
      `SELECT spent FROM energy_usage WHERE user_id = $1`,
      [owner.id],
    );
    expect(energy).toMatchObject([{ spent: 1 }]);
    expect(
      sent.filter((message) => message.includes('Tersimpan di grup')),
    ).toHaveLength(1);
    const dueAt = new Date(ownItems.body[0].dueAt);
    await groups.sweep(new Date(dueAt.getTime() + 1000));
    await groups.sweep(new Date(dueAt.getTime() + 1000));
    expect(
      sent.filter((message) => message.includes('Pengingat grup: Rapat trip')),
    ).toHaveLength(1);

    // Re-adding the bot creates a new ownership boundary. A later Max owner
    // must never inherit the first owner's group items.
    await groups.leaveOwned(owner.id, groupId);
    await source.getRepository(User).update(other.id, { plan: 'max' });
    await source.getRepository(ChannelLink).save({
      userId: other.id,
      channel: 'telegram',
      channelUserId: '990002',
      isActive: true,
      verifiedAt: new Date(),
    });
    await groups.handle({
      channel: 'telegram',
      chatType: 'supergroup',
      channelUserId: chatId,
      senderId: '990002',
      channelMessageId: 'join-new-owner',
      botMembership: 'joined',
      receivedAt: new Date(),
      raw: null,
    });
    const nextCode = await request(app.getHttpServer())
      .post('/api/v1/groups/activation')
      .set('Cookie', otherCookie)
      .expect(201);
    await groups.handle({
      channel: 'telegram',
      chatType: 'supergroup',
      channelUserId: chatId,
      senderId: '990002',
      channelMessageId: newOwnerActivationMessageId,
      text: `/sambunggrup ${nextCode.body.code}`,
      receivedAt: new Date(),
      raw: null,
    });
    const nextGroups = await request(app.getHttpServer())
      .get('/api/v1/groups')
      .set('Cookie', otherCookie)
      .expect(200);
    newGroupId = nextGroups.body.find(
      (group: { status: string }) => group.status === 'active',
    ).id;
    expect(newGroupId).not.toBe(groupId);
    const newOwnerItems = await request(app.getHttpServer())
      .get(`/api/v1/groups/${newGroupId}/items`)
      .set('Cookie', otherCookie)
      .expect(200);
    expect(newOwnerItems.body).toEqual([]);
    const oldOwnerItems = await request(app.getHttpServer())
      .get(`/api/v1/groups/${groupId}/items`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(oldOwnerItems.body).toHaveLength(1);
  });

  it('runs the shared agent with group-scoped identity and owner energy', async () => {
    const messageId = randomUUID();
    await groups.handle({
      channel: 'telegram', chatType: 'supergroup', channelUserId: chatId,
      senderId: 'group-member-2', channelMessageId: messageId,
      text: '@satsy catat agenda perjalanan bersama', addressedToBot: true,
      receivedAt: new Date(), raw: null,
    });
    const [turn] = await source.query<{ id: string; user_id: string }[]>(
      `SELECT id, user_id FROM agent_turns WHERE channel_message_id = $1`,
      [messageId],
    );
    workspaceTurnIds.push(turn.id);
    const respond = vi.fn(async () => ({
      text: 'Agenda perjalanan tercatat untuk grup.',
      model: 'test',
      usage: { inputTokens: 1, outputTokens: 1, cachedTokens: 0, reasoningTokens: 0 },
      toolCalls: 0,
    }));
    const send = vi.fn(async () => ({ channelMessageId: randomUUID() }));
    const worker = new ConversationWorker(
      source,
      moduleFixture.get(EnergyService),
      moduleFixture.get(ConversationsRepository),
      moduleFixture.get(MessagesRepository),
      { respond } as never,
      moduleFixture.get(UsersRepository),
      moduleFixture.get(UserPreferencesRepository),
      moduleFixture.get(ChannelLinkingService),
      { prepare: vi.fn(async () => ({ state: 'ready' })) } as never,
      { get: () => ({ send }) } as never,
      {} as never,
      {} as never,
      moduleFixture.get(ConfigService),
    );
    expect(await worker.run({ userId: turn.user_id, turnId: turn.id })).toBe('done');
    expect(respond).toHaveBeenCalledWith(expect.objectContaining({
      user: expect.objectContaining({ id: turn.user_id, accountKind: 'group' }),
      group: expect.objectContaining({ id: newGroupId, channel: 'telegram' }),
    }));
    expect(send).toHaveBeenCalledWith(chatId, expect.objectContaining({
      text: 'Agenda perjalanan tercatat untuk grup.',
    }));
    const [stored] = await source.query<{ reply: string }[]>(
      `SELECT reply FROM group_turns WHERE group_id = $1 AND channel_message_id = $2`,
      [newGroupId, messageId],
    );
    expect(stored.reply).toBe('Agenda perjalanan tercatat untuk grup.');
    const secondMessageId = randomUUID();
    await groups.handle({
      channel: 'telegram', chatType: 'supergroup', channelUserId: chatId,
      senderId: 'another-group-member', channelMessageId: secondMessageId,
      text: '@satsy agenda tadi apa?', addressedToBot: true,
      receivedAt: new Date(), raw: null,
    });
    const [secondTurn] = await source.query<{ id: string; user_id: string }[]>(
      `SELECT id, user_id FROM agent_turns WHERE channel_message_id = $1`,
      [secondMessageId],
    );
    workspaceTurnIds.push(secondTurn.id);
    expect(await worker.run({ userId: secondTurn.user_id, turnId: secondTurn.id })).toBe('done');
    const secondRequest = respond.mock.calls[1]?.[0] as {
      history: { role: string; content: string }[];
      group: { speaker: string };
    };
    expect(secondRequest.history[0]?.content).toMatch(/^\[Member [a-f0-9]{8}\]/);
    expect(secondRequest.history[0]?.content).not.toContain('group-member-2');
    expect(secondRequest.group.speaker).toMatch(/^Member [a-f0-9]{8}$/);
  });

  it('explains the Max requirement and leaves a group that was not activated', async () => {
    const ownerCookie = `${SESSION_COOKIE}=${sessions.mintToken(owner.id)}`;
    const activation = await request(app.getHttpServer())
      .post('/api/v1/groups/activation')
      .set('Cookie', ownerCookie)
      .expect(201);
    await groups.handle({
      channel: 'telegram',
      chatType: 'group',
      channelUserId: otherChatId,
      senderId: 'unregistered-admin',
      channelMessageId: 'join-other',
      botMembership: 'joined',
      receivedAt: new Date(),
      raw: null,
    });
    await groups.handle({
      channel: 'telegram',
      chatType: 'group',
      channelUserId: otherChatId,
      senderId: 'unregistered-admin',
      channelMessageId: badActivationMessageId,
      text: `/sambunggrup ${activation.body.code}`,
      receivedAt: new Date(),
      raw: null,
    });
    expect(
      sent.some((message) =>
        message.includes('memerlukan admin dengan paket Max'),
      ),
    ).toBe(true);
    await groups.sweep(new Date(Date.now() + 11 * 60_000));
    expect(telegram.leaveChat).toHaveBeenCalledWith(otherChatId);
    const rows = await source.query(
      `SELECT status FROM groups WHERE channel_group_id = $1`,
      [otherChatId],
    );
    expect(rows).toMatchObject([{ status: 'left' }]);
  });

  it('activates a WhatsApp group only for a linked Max admin and keeps its items separate', async () => {
    const ownerCookie = `${SESSION_COOKIE}=${sessions.mintToken(owner.id)}`;
    const activation = await request(app.getHttpServer())
      .post('/api/v1/groups/activation')
      .set('Cookie', ownerCookie)
      .send({ channel: 'whatsapp' })
      .expect(201);
    expect(activation.body).toMatchObject({ botContact: '628999', botUrl: '' });
    await groups.handle({
      channel: 'whatsapp',
      chatType: 'group',
      channelUserId: whatsappChatId,
      channelMessageId: 'wa-join',
      botMembership: 'joined',
      receivedAt: new Date(),
      raw: null,
    });
    waha.groupParticipants.mockResolvedValueOnce([
      { id: '123456@lid', role: 'participant' },
      { id: '628999@c.us', role: 'participant' },
    ]);
    await groups.handle({
      channel: 'whatsapp', chatType: 'group', channelUserId: whatsappChatId,
      senderId: '123456@lid', channelMessageId: 'wa-not-admin',
      text: `/sambunggrup ${activation.body.code}`, receivedAt: new Date(), raw: null,
    });
    const pending = await source.query<{ status: string }[]>(
      `SELECT status FROM groups WHERE channel = 'whatsapp' AND channel_group_id = $1`, [whatsappChatId],
    );
    expect(pending[0]?.status).toBe('pending');
    await groups.handle({
      channel: 'whatsapp',
      chatType: 'group',
      channelUserId: whatsappChatId,
      senderId: '123456@lid',
      channelMessageId: 'wa-activate',
      text: `/sambunggrup ${activation.body.code}`,
      receivedAt: new Date(),
      raw: null,
    });
    const listed = await request(app.getHttpServer())
      .get('/api/v1/groups')
      .set('Cookie', ownerCookie)
      .expect(200);
    const group = listed.body.find(
      (entry: { channel: string; status: string }) =>
        entry.channel === 'whatsapp' && entry.status === 'active',
    );
    expect(group).toMatchObject({ title: 'Trip WA' });
    const inbound = {
      channel: 'whatsapp' as const,
      chatType: 'group' as const,
      channelUserId: whatsappChatId,
      senderId: '628456@c.us',
      channelMessageId: 'wa-reminder',
      text: '/satsy ingetin rapat',
      addressedToBot: true,
      receivedAt: new Date(),
      raw: null,
    };
    await groups.process(inbound);
    await groups.process(inbound);
    const items = await request(app.getHttpServer())
      .get(`/api/v1/groups/${group.id}/items`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(items.body).toHaveLength(1);
    whatsappReminderId = items.body[0].id;
    await groups.deliverReminder(
      whatsappReminderId,
      new Date(new Date(items.body[0].dueAt).getTime() + 1000),
    );
    expect(waha.request).toHaveBeenCalledWith(
      '/api/sendText',
      expect.objectContaining({
        chatId: whatsappChatId,
        text: expect.stringContaining('Pengingat grup'),
      }),
    );
    expect(waha.request).toHaveBeenCalledWith(
      '/api/sendText',
      expect.objectContaining({ chatId: whatsappChatId }),
    );
    await request(app.getHttpServer())
      .delete(`/api/v1/groups/${group.id}`)
      .set('Cookie', ownerCookie)
      .expect(200);
    expect(waha.leaveGroup).toHaveBeenCalledWith(whatsappChatId);
  });
});
