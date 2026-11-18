import { randomUUID } from 'node:crypto';
import { Test, type TestingModule } from '@nestjs/testing';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import { DatabaseModule } from '../src/database/database.module.js';
import {
  ChannelLink,
  Subscription,
  User,
} from '../src/database/entities/index.js';
import { PlanReminderService } from '../src/modules/billing/plan-reminder.service.js';
import { PlanReminderProcessor } from '../src/modules/billing/plan-reminder.processor.js';
import { PlanReminderQueue } from '../src/modules/billing/plan-reminder-queue.service.js';
import type { PlanReminderJob } from '../src/modules/billing/plan-reminder-window.js';
import { MailProcessor } from '../src/modules/mail/mail.processor.js';
import type { MailQueue } from '../src/modules/mail/mail-queue.service.js';
import type { MailJob, MailMessage } from '../src/modules/mail/mail-job.js';
import type { ResendClient } from '../src/modules/mail/resend.client.js';
import type { DeliveryService } from '../src/modules/delivery/delivery.service.js';
import { Queue, Worker, type Job } from 'bullmq';

const now = new Date('2026-11-18T05:00:00Z');
describe('Subscription reminders with persisted accounts', () => {
  let moduleRef: TestingModule;
  let source: DataSource;
  let service: PlanReminderService;
  let processor: PlanReminderProcessor;
  let emailProcessor: MailProcessor;
  const ids: string[] = [];
  const queuedMail = new Map<string, MailJob>();
  const queuedChat = new Map<string, PlanReminderJob>();
  const delivery = {
    deliver: vi.fn().mockResolvedValue({ channel: 'telegram' }),
  };
  const resend = { send: vi.fn().mockResolvedValue('fake-email') };
  beforeAll(async () => {
    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [configuration],
          validate: validateEnv,
          envFilePath: ['.env.local', '.env'],
        }),
        DatabaseModule,
      ],
    }).compile();
    source = moduleRef.get(DataSource);
    const config = moduleRef.get(ConfigService);
    const mail = {
      enqueueOnce: async (message: MailMessage, key: string) => {
        if (queuedMail.has(key)) return false;
        queuedMail.set(key, { ...message, idempotencyKey: key });
        return true;
      },
    } as MailQueue;
    const chat = {
      enqueue: async (data: PlanReminderJob) => {
        queuedChat.set(`${data.userId}:${data.expiresAt}:${data.stage}`, data);
      },
    } as unknown as PlanReminderQueue;
    service = new PlanReminderService(source, mail, config, chat);
    processor = new PlanReminderProcessor(
      source,
      delivery as unknown as DeliveryService,
      config,
    );
    emailProcessor = new MailProcessor(
      resend as unknown as ResendClient,
      source,
    );
  });
  beforeEach(() => {
    queuedMail.clear();
    queuedChat.clear();
    delivery.deliver.mockClear();
    resend.send.mockClear();
  });
  afterEach(async () => {
    vi.useRealTimers();
    for (const id of ids.splice(0)) await source.getRepository(User).delete(id);
  });
  afterAll(async () => {
    await moduleRef.close();
  });
  async function account(expiresAt: Date, plan: User['plan'] = 'pro') {
    const user = await source.getRepository(User).save(
      source.getRepository(User).create({
        googleSub: `reminder-${randomUUID()}`,
        email: 'reminder@example.test',
        displayName: 'Reminder Test',
        timezone: 'Asia/Jakarta',
        plan,
        planExpiresAt: expiresAt,
      }),
    );
    ids.push(user.id);
    return user;
  }
  it('finds H-3 accounts, sends email without a connector, and drops both queued notices after renewal', async () => {
    const user = await account(new Date('2026-11-21T05:00:00Z'));
    await service.sweep(now);
    await service.sweep(now);
    const email = [...queuedMail.values()].find(
      (m) => m.subscriptionReminder?.userId === user.id,
    )!;
    const chat = [...queuedChat.values()].find((m) => m.userId === user.id)!;
    expect(email.subject).toContain('3 hari lagi');
    expect(chat.stage).toBe('first');
    expect(
      [...queuedMail.values()].filter(
        (m) => m.subscriptionReminder?.userId === user.id,
      ),
    ).toHaveLength(1);
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    await emailProcessor.process({ data: email } as Job<MailJob>);
    expect(resend.send).toHaveBeenCalledOnce();
    await processor.send(chat, now);
    expect(delivery.deliver).not.toHaveBeenCalled();
    await source
      .getRepository(User)
      .update(user.id, { planExpiresAt: new Date('2026-12-21T05:00:00Z') });
    resend.send.mockClear();
    await emailProcessor.process({ data: email } as Job<MailJob>);
    await processor.send(chat, now);
    expect(resend.send).not.toHaveBeenCalled();
    expect(delivery.deliver).not.toHaveBeenCalled();
  });
  it('retains successful connector jobs in Redis across repeated enqueue and worker restarts', async () => {
    const user = await account(new Date('2026-11-21T05:00:00Z'));
    await source
      .getRepository(ChannelLink)
      .save({
        userId: user.id,
        channel: 'telegram',
        channelUserId: randomUUID(),
        verifiedAt: now,
        isActive: true,
      });
    const name = `plan-reminder-test-${randomUUID()}`;
    const connection = {
      url: moduleRef
        .get(ConfigService)
        .getOrThrow<{ redisUrl: string }>('queue').redisUrl,
    };
    const queue = new Queue<PlanReminderJob>(name, { connection });
    const producer = new PlanReminderQueue(queue);
    const data: PlanReminderJob = {
      userId: user.id,
      expiresAt: user.planExpiresAt!.toISOString(),
      tier: 'pro',
      stage: 'first',
    };
    const worker = new Worker(
      name,
      async (job) => processor.send(job.data, now),
      { connection, autorun: false },
    );
    try {
      await producer.enqueue(data);
      await producer.enqueue(data);
      expect(await queue.getWaitingCount()).toBe(1);
      const completed = new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(
          () => reject(new Error('connector job did not complete')),
          10000,
        );
        worker.once('completed', () => {
          clearTimeout(timeout);
          resolve();
        });
        worker.once('failed', (_job, error) => {
          clearTimeout(timeout);
          reject(error);
        });
      });
      void worker.run();
      await completed;
      await worker.close();
      await producer.enqueue(data);
      expect(await queue.getCompletedCount()).toBe(1);
      expect(await queue.getWaitingCount()).toBe(0);
      expect(delivery.deliver).toHaveBeenCalledOnce();
    } finally {
      await worker.close();
      await queue.obliterate({ force: true });
      await queue.close();
    }
  });

  it('recovers H0 from the subscription after a midnight downgrade and delivers through its connected WhatsApp', async () => {
    const expiresAt = new Date('2026-11-17T17:00:00Z');
    const user = await account(expiresAt, 'free');
    await source
      .getRepository(User)
      .update(user.id, { planExpiresAt: null, primaryChannel: 'whatsapp' });
    await source.getRepository(Subscription).save({
      userId: user.id,
      plan: 'pro_monthly',
      status: 'active',
      priceIdr: 29000,
      currentPeriodStart: new Date('2026-10-17T17:00:00Z'),
      currentPeriodEnd: expiresAt,
    });
    await source.getRepository(ChannelLink).save({
      userId: user.id,
      channel: 'whatsapp',
      channelUserId: `${randomUUID()}@c.us`,
      verifiedAt: now,
      isActive: true,
    });
    await service.sweep(now);
    const email = [...queuedMail.values()].find(
      (m) => m.subscriptionReminder?.userId === user.id,
    )!;
    const chat = [...queuedChat.values()].find((m) => m.userId === user.id)!;
    expect(email.subject).toBe('Satsy Pro kamu berakhir hari ini');
    expect(chat.stage).toBe('expiry-day');
    await processor.send(chat, now);
    expect(delivery.deliver).toHaveBeenCalledWith(
      expect.objectContaining({ id: user.id }),
      expect.objectContaining({
        channel: 'whatsapp',
        text: expect.stringContaining('hari ini'),
      }),
    );
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(now);
    await emailProcessor.process({ data: email } as Job<MailJob>);
    expect(resend.send).toHaveBeenCalledOnce();
  });
});
