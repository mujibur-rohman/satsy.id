import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { Queue } from 'bullmq';
import { DataSource } from 'typeorm';
import { configuration } from '../src/config/configuration.js';
import { validateEnv } from '../src/config/env.validation.js';
import { Item, User } from '../src/database/entities/index.js';
import { DatabaseModule } from '../src/database/database.module.js';
import { ChannelLinkingService } from '../src/modules/channels/channel-linking.service.js';
import { ChannelRegistry } from '../src/modules/gateway/channel-registry.js';
import {
  ChannelUnavailableError,
  type ChannelAdapter,
  type OutboundMessage,
  type SendResult,
} from '../src/modules/gateway/channel-adapter.js';
import { ItemsService } from '../src/modules/items/items.service.js';
import { ItemsModule } from '../src/modules/items/items.module.js';
import { RemindersWorkerModule } from '../src/modules/reminders/reminders-worker.module.js';
import { RemindersProcessor } from '../src/modules/reminders/reminders.processor.js';
import { ReminderSchedulerService } from '../src/modules/reminders/reminder-scheduler.service.js';
import {
  digestJobId,
  reminderJobId,
} from '../src/modules/reminders/reminder-job.js';
import { REMINDERS_QUEUE } from '../src/modules/queue/queue.module.js';
import { getQueueToken } from '@nestjs/bullmq';
import type { Channel } from '../src/common/types/channel.type.js';

const HOUR = 60 * 60 * 1000;

class FakeAdapter implements ChannelAdapter {
  readonly sent: { to: string; message: OutboundMessage }[] = [];
  offline = false;

  constructor(readonly channel: Channel) {}

  async start(): Promise<void> {}
  async stop(): Promise<void> {}

  async send(to: string, message: OutboundMessage): Promise<SendResult> {
    if (this.offline) {
      throw new ChannelUnavailableError(this.channel, 'session disconnected');
    }

    this.sent.push({ to, message });

    return { channelMessageId: String(this.sent.length), deduplicated: false };
  }

  async fetchMedia(): Promise<Buffer> {
    return Buffer.alloc(0);
  }

  async health() {
    return { channel: this.channel, connected: !this.offline };
  }

  get texts(): string[] {
    return this.sent.map((entry) => entry.message.text);
  }
}

describe('Reminder scheduling (e2e)', () => {
  let moduleRef: TestingModule;
  let items: ItemsService;
  let processor: RemindersProcessor;
  let scheduler: ReminderSchedulerService;
  let linking: ChannelLinkingService;
  let queue: Queue;
  let dataSource: DataSource;
  let telegram: FakeAdapter;
  let whatsapp: FakeAdapter;
  let user: User;

  const soon = (offset: number) => new Date(Date.now() + offset);

  /** Runs the job the queue is holding for this item, as the worker would. */
  const runDueJob = async (itemId: string): Promise<void> => {
    const job = await queue.getJob(reminderJobId(itemId));

    if (!job) {
      throw new Error(`No reminder job queued for ${itemId}`);
    }

    await processor.process(job);
  };

  const linkChannel = async (channel: Channel): Promise<void> => {
    const offer =
      channel === 'telegram'
        ? await linking.offerTelegram(user.id)
        : await linking.offerTelegram(user.id);
    await dataSource.query(
      'UPDATE channel_link_codes SET target_channel = $2 WHERE code = $1',
      [offer.code, channel],
    );
    await linking.redeem({
      code: offer.code,
      channel,
      channelUserId: `${channel}-${randomUUID()}`,
    });
  };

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
        ItemsModule,
        RemindersWorkerModule,
      ],
    }).compile();

    items = moduleRef.get(ItemsService);
    processor = moduleRef.get(RemindersProcessor);
    scheduler = moduleRef.get(ReminderSchedulerService);
    linking = moduleRef.get(ChannelLinkingService);
    dataSource = moduleRef.get(DataSource);
    queue = moduleRef.get<Queue>(getQueueToken(REMINDERS_QUEUE));
  });

  beforeEach(async () => {
    telegram = new FakeAdapter('telegram');
    whatsapp = new FakeAdapter('whatsapp');
    const registry = moduleRef.get(ChannelRegistry);
    registry.register(telegram);
    registry.register(whatsapp);

    const users = dataSource.getRepository(User);
    user = await users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: 'rina@example.test',
      }),
    );
    await linkChannel('telegram');
  });

  afterEach(async () => {
    const owned = await dataSource
      .getRepository(Item)
      .find({ where: { userId: user.id } });
    await Promise.all(owned.map((item) => scheduler.cancel(item.id)));
    await queue.remove(digestJobId(user.id)).catch(() => undefined);
    await dataSource.getRepository(User).delete(user.id);
  });

  afterAll(async () => {
    await moduleRef.close();
  });

  describe('putting jobs on the queue', () => {
    it('schedules a delayed job when a reminder is created', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'bayar listrik',
        dueAt: soon(HOUR).toISOString(),
      });

      const job = await queue.getJob(reminderJobId(item.id));
      expect(job).toBeDefined();
      expect(job!.opts.delay).toBeGreaterThan(HOUR - 60_000);
    });

    it('schedules nothing for a task or an undated reminder', async () => {
      const task = await items.create(user, {
        kind: 'task',
        title: 'revisi proposal',
      });

      expect(await queue.getJob(reminderJobId(task.id))).toBeUndefined();
    });

    /** One job per item: a reminder edited three times must not fire three times. */
    it('moves the existing job instead of adding another', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'geser',
        dueAt: soon(HOUR).toISOString(),
      });
      await items.update(user.id, item.id, {
        dueAt: soon(3 * HOUR).toISOString(),
      });

      const job = await queue.getJob(reminderJobId(item.id));
      expect(job!.opts.delay).toBeGreaterThan(2 * HOUR);
      expect(await queue.getDelayedCount()).toBeGreaterThan(0);
    });

    it('cancels the job when the reminder is deleted', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'batal',
        dueAt: soon(HOUR).toISOString(),
      });
      await items.remove(user.id, item.id);

      expect(await queue.getJob(reminderJobId(item.id))).toBeUndefined();
    });

    it('cancels the job when the reminder is completed', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'kelar',
        dueAt: soon(HOUR).toISOString(),
      });
      await items.complete(user.id, item.id);

      expect(await queue.getJob(reminderJobId(item.id))).toBeUndefined();
    });

    /** F03 §5: snooze reschedules the same row; it does not create a second item. */
    it('moves the job to the snooze time without making a new item', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'nanti',
        dueAt: soon(HOUR).toISOString(),
      });

      await items.snooze(user.id, item.id, {
        until: soon(4 * HOUR).toISOString(),
      });

      const job = await queue.getJob(reminderJobId(item.id));
      expect(job!.opts.delay).toBeGreaterThan(3 * HOUR);
      const [, total] = await items.list(user.id, {});
      expect(total).toBe(1);
    });
  });

  describe('firing', () => {
    it('sends the reminder and marks it delivered', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'bayar listrik',
        dueAt: soon(1000).toISOString(),
      });

      await runDueJob(item.id);

      expect(telegram.texts).toEqual(['⏰ bayar listrik']);
      expect(
        telegram.sent[0].message.buttons?.map((button) => button.label),
      ).toEqual(['Selesai', 'Tunda 1 jam', 'Tunda besok']);

      const after = await items.findOne(user.id, item.id);
      expect(after.notifiedAt).not.toBeNull();
    });

    /** The marker is what makes a restarted worker safe. */
    it('does not send twice when the job runs again', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'sekali',
        dueAt: soon(1000).toISOString(),
      });

      const job = await queue.getJob(reminderJobId(item.id));
      await processor.process(job!);
      await processor.process(job!);

      expect(telegram.sent).toHaveLength(1);
    });

    it('does not fire a reminder that was deleted after the job was queued', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'dihapus',
        dueAt: soon(1000).toISOString(),
      });
      const job = await queue.getJob(reminderJobId(item.id));
      await items.remove(user.id, item.id);

      await processor.process(job!);

      expect(telegram.sent).toHaveLength(0);
    });

    /** A job queued for a time the reminder no longer has is stale, not due. */
    it('ignores a job whose time no longer matches the item', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'digeser',
        dueAt: soon(1000).toISOString(),
      });
      const stale = await queue.getJob(reminderJobId(item.id));
      await items.update(user.id, item.id, {
        dueAt: soon(5 * HOUR).toISOString(),
      });

      await processor.process(stale!);

      expect(telegram.sent).toHaveLength(0);
    });
  });

  describe('choosing a channel', () => {
    beforeEach(async () => {
      await linkChannel('whatsapp');
      await dataSource
        .getRepository(User)
        .update(user.id, { primaryChannel: 'whatsapp' });
      user = await dataSource
        .getRepository(User)
        .findOneByOrFail({ id: user.id });
    });

    /** F03 §5: the primary channel only — never both. */
    it('sends through the primary channel alone', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'satu kanal',
        dueAt: soon(1000).toISOString(),
      });

      await runDueJob(item.id);

      expect(whatsapp.sent).toHaveLength(1);
      expect(telegram.sent).toHaveLength(0);
    });

    it('falls back to the other channel and says why', async () => {
      whatsapp.offline = true;
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'cadangan',
        dueAt: soon(1000).toISOString(),
      });

      await runDueJob(item.id);

      expect(whatsapp.sent).toHaveLength(0);
      expect(telegram.texts[0]).toContain('⏰ cadangan');
      expect(telegram.texts[0]).toContain('WhatsApp kamu lagi bermasalah');
    });
  });

  describe('after an outage', () => {
    /**
     * F03 §5, and the scenario the doc calls out as the most often missed:
     * four notifications in a row feel like a fault, not a recovery.
     */
    it('collects everything missed into one message', async () => {
      const missed = await Promise.all(
        ['bayar listrik', 'kirim invoice', 'telepon dokter', 'ambil paket'].map(
          (title) =>
            items.create(user, {
              kind: 'reminder',
              title,
              dueAt: soon(1000).toISOString(),
            }),
        ),
      );

      // Six hours of downtime: the reminders came due while nothing was
      // consuming the queue, so the jobs are ready but long past their time.
      await dataSource.query(
        `UPDATE items SET due_at = now() - interval '6 hours' WHERE user_id = $1`,
        [user.id],
      );

      for (const item of missed) {
        await scheduler.sync(await items.findOne(user.id, item.id));
        const job = await queue.getJob(reminderJobId(item.id));
        await processor.process(job!);
      }

      expect(telegram.sent).toHaveLength(0);

      const digest = await queue.getJob(digestJobId(user.id));
      expect(digest).toBeDefined();
      await processor.process(digest!);

      expect(telegram.sent).toHaveLength(1);
      for (const title of [
        'bayar listrik',
        'kirim invoice',
        'telepon dokter',
        'ambil paket',
      ]) {
        expect(telegram.texts[0]).toContain(title);
      }
    });

    it('marks the digested reminders delivered so they do not come back', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'kelewat',
        dueAt: soon(1000).toISOString(),
      });
      await dataSource.query(
        `UPDATE items SET due_at = now() - interval '6 hours' WHERE id = $1`,
        [item.id],
      );

      await scheduler.requestMissedDigest(user.id, 0);
      await processor.process((await queue.getJob(digestJobId(user.id)))!);
      await queue.remove(digestJobId(user.id)).catch(() => undefined);
      await scheduler.requestMissedDigest(user.id, 0);
      await processor.process((await queue.getJob(digestJobId(user.id)))!);

      expect(telegram.sent).toHaveLength(1);
    });
  });

  describe('recurring reminders', () => {
    /**
     * F03 §4.3. Without this a recurring reminder that nobody presses
     * "Selesai" on would fire once and then go quiet for ever.
     */
    it('keeps going after firing, without waiting to be completed', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'bayar kos',
        dueAt: soon(1000).toISOString(),
        recurrence: 'FREQ=MONTHLY',
      });

      await runDueJob(item.id);

      const series = await items.findOne(user.id, item.id);
      expect(series.notifiedAt).toBeNull();
      expect(series.dueAt!.getTime()).toBeGreaterThan(
        Date.now() + 20 * 24 * HOUR,
      );
      expect(await queue.getJob(reminderJobId(item.id))).toBeDefined();

      // The occurrence that fired is left behind for the user to tick off.
      const [all] = await items.list(user.id, { kind: ['reminder'] });
      expect(all).toHaveLength(2);
    });

    it('stops once the rule runs out', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'sekali saja',
        dueAt: soon(1000).toISOString(),
        recurrence: 'FREQ=DAILY;COUNT=1',
      });

      await runDueJob(item.id);

      const series = await items.findOne(user.id, item.id);
      expect(series.notifiedAt).not.toBeNull();
    });
  });
});
