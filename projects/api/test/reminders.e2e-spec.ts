import { randomUUID } from 'node:crypto';
import { ConfigModule } from '@nestjs/config';
import { Test, type TestingModule } from '@nestjs/testing';
import { DelayedError, Queue, Worker } from 'bullmq';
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
import { ItemsRepository } from '../src/modules/items/items.repository.js';
import { ItemsService } from '../src/modules/items/items.service.js';
import { ItemsModule } from '../src/modules/items/items.module.js';
import { RemindersWorkerModule } from '../src/modules/reminders/reminders-worker.module.js';
import { RemindersProcessor } from '../src/modules/reminders/reminders.processor.js';
import { ReminderSchedulerService } from '../src/modules/reminders/reminder-scheduler.service.js';
import {
  REMINDER_DUE_JOB,
  digestJobId,
  leadJobId,
  reminderJobId,
} from '../src/modules/reminders/reminder-job.js';
import { REMINDERS_QUEUE } from '../src/modules/queue/queue.module.js';
import { getQueueToken } from '@nestjs/bullmq';
import type { Channel } from '../src/common/types/channel.type.js';

const HOUR = 60 * 60 * 1000;

class FakeAdapter implements ChannelAdapter {
  readonly sent: { to: string; message: OutboundMessage }[] = [];
  offline = false;
  readonly attempts: OutboundMessage[] = [];
  private readonly sentKeys = new Set<string>();

  constructor(readonly channel: Channel) {}

  async start(): Promise<void> {}
  async stop(): Promise<void> {}
  readonly typed: string[] = [];
  async typing(to: string) {
    this.typed.push(to);
  }

  async send(to: string, message: OutboundMessage): Promise<SendResult> {
    this.attempts.push(message);
    if (this.offline) {
      throw new ChannelUnavailableError(this.channel, 'session disconnected');
    }

    if (this.sentKeys.has(message.idempotencyKey)) {
      return { channelMessageId: '', deduplicated: true };
    }
    this.sentKeys.add(message.idempotencyKey);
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

  /** The same, for the heads-up job. */
  const runLeadJob = async (itemId: string): Promise<void> => {
    const job = await queue.getJob(leadJobId(itemId));

    if (!job) {
      throw new Error(`No heads-up job queued for ${itemId}`);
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
    // This suite is about scheduling and delivery, not about plans: Max is
    // here so WhatsApp delivery is available to the scenarios that need it.
    user = await users.save(
      users.create({
        googleSub: `test-${randomUUID()}`,
        email: 'rina@example.test',
        plan: 'max',
        planExpiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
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
      await items.update(user, item.id, {
        dueAt: soon(3 * HOUR).toISOString(),
      });

      const job = await queue.getJob(reminderJobId(item.id));
      expect(job!.opts.delay).toBeGreaterThan(2 * HOUR);
      expect(await queue.getDelayedCount()).toBeGreaterThan(0);
    });

    describe('the heads-up before the hour', () => {
      it('rides alongside the due job rather than replacing it', async () => {
        const item = await items.create(user, {
          kind: 'reminder',
          title: 'nge-gym',
          dueAt: soon(HOUR).toISOString(),
          leadMinutes: 15,
        });

        const due = await queue.getJob(reminderJobId(item.id));
        const lead = await queue.getJob(leadJobId(item.id));

        expect(due!.opts.delay).toBeGreaterThan(HOUR - 60_000);
        expect(lead!.opts.delay).toBeLessThan(46 * 60_000);
        expect(lead!.opts.delay).toBeGreaterThan(44 * 60_000);
      });

      /** Two messages at once is worse than one, so the early one is dropped. */
      it('is skipped when its moment has already gone', async () => {
        const item = await items.create(user, {
          kind: 'reminder',
          title: 'sebentar lagi',
          dueAt: soon(5 * 60_000).toISOString(),
          leadMinutes: 60,
        });

        expect(await queue.getJob(reminderJobId(item.id))).toBeDefined();
        expect(await queue.getJob(leadJobId(item.id))).toBeUndefined();
      });

      /**
       * A snooze is the user naming the moment they want to hear from us.
       * Answering it early is the pestering they just asked us to stop.
       */
      it('is dropped when the reminder is snoozed', async () => {
        const item = await items.create(user, {
          kind: 'reminder',
          title: 'nanti aja',
          dueAt: soon(HOUR).toISOString(),
          leadMinutes: 15,
        });
        expect(await queue.getJob(leadJobId(item.id))).toBeDefined();

        await items.snooze(user, item.id, {
          until: soon(3 * HOUR).toISOString(),
        });

        expect(await queue.getJob(reminderJobId(item.id))).toBeDefined();
        expect(await queue.getJob(leadJobId(item.id))).toBeUndefined();
      });

      it('goes away with the reminder it belongs to', async () => {
        const item = await items.create(user, {
          kind: 'reminder',
          title: 'batal juga',
          dueAt: soon(HOUR).toISOString(),
          leadMinutes: 15,
        });
        await items.remove(user.id, item.id);

        expect(await queue.getJob(leadJobId(item.id))).toBeUndefined();
      });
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
      await items.complete(user, item.id);

      expect(await queue.getJob(reminderJobId(item.id))).toBeUndefined();
    });

    /** F03 §5: snooze reschedules the same row; it does not create a second item. */
    it('moves the job to the snooze time without making a new item', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'nanti',
        dueAt: soon(HOUR).toISOString(),
      });

      await items.snooze(user, item.id, {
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

      expect(telegram.texts).toEqual([
        '⏰ bayar listrik nih, sekarang waktunya.',
      ]);
      expect(
        telegram.sent[0].message.buttons?.map((button) => button.label),
      ).toEqual(['Selesai', 'Tunda 1 jam', 'Tunda besok']);

      const after = await items.findOne(user.id, item.id);
      expect(after.notifiedAt).not.toBeNull();
    });

    it('sends English copy and English buttons for an English account', async () => {
      await dataSource.getRepository(User).update(user.id, { locale: 'en-US' });
      user.locale = 'en-US';
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'pay electricity',
        dueAt: soon(1000).toISOString(),
      });

      await runDueJob(item.id);

      expect(telegram.texts).toEqual(['⏰ pay electricity — it’s time.']);
      expect(
        telegram.sent[0].message.buttons?.map((button) => button.label),
      ).toEqual(['Done', 'Snooze 1 hour', 'Snooze until tomorrow']);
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

    it('retries a failed send without marking the reminder delivered', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'coba lagi',
        dueAt: soon(1000).toISOString(),
      });
      telegram.offline = true;
      await expect(runDueJob(item.id)).rejects.toThrow('No channel');
      expect((await items.findOne(user.id, item.id)).notifiedAt).toBeNull();

      telegram.offline = false;
      await runDueJob(item.id);
      await runDueJob(item.id);
      expect(telegram.texts).toEqual(['⏰ coba lagi nih, sekarang waktunya.']);
      expect((await items.findOne(user.id, item.id)).notifiedAt).not.toBeNull();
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
      await items.update(user, item.id, {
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

    it('does not fall back to an inactive channel', async () => {
      whatsapp.offline = true;
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'cadangan',
        dueAt: soon(1000).toISOString(),
      });

      await expect(runDueJob(item.id)).rejects.toThrow();

      expect(whatsapp.sent).toHaveLength(0);
      expect(telegram.sent).toHaveLength(0);
    });
  });

  describe('delivering the heads-up', () => {
    it('says how long is left, and leaves the due message untouched', async () => {
      await linkChannel('telegram');
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'nge-gym',
        dueAt: soon(HOUR).toISOString(),
        leadMinutes: 15,
      });

      await runLeadJob(item.id);

      expect(telegram.sent).toHaveLength(1);
      expect(telegram.sent[0].message.text).toBe(
        '⏰ 15 menit lagi nge-gym — siap-siap ya.',
      );
      expect(
        telegram.sent[0].message.buttons?.map((button) => button.label),
      ).toEqual(['Selesai']);

      // The heads-up owns nothing: the due job must still fire on its own.
      const row = await items.findOne(user.id, item.id);
      expect(row.notifiedAt).toBeNull();
      expect(row.status).toBe('active');

      await runDueJob(item.id);
      expect(telegram.sent).toHaveLength(2);
      expect(telegram.sent[1].message.text).toBe(
        '⏰ nge-gym nih, sekarang waktunya.',
      );
    });

    it('says nothing once the moment it was warning about has arrived', async () => {
      await linkChannel('telegram');
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'kelewat',
        dueAt: soon(HOUR).toISOString(),
        leadMinutes: 15,
      });
      await dataSource.query(
        `UPDATE items SET due_at = now() - interval '1 minute' WHERE id = $1`,
        [item.id],
      );

      await runLeadJob(item.id);

      expect(telegram.sent).toHaveLength(0);
    });

    it('says nothing when the reminder was finished in the meantime', async () => {
      await linkChannel('telegram');
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'udah duluan',
        dueAt: soon(HOUR).toISOString(),
        leadMinutes: 15,
      });
      await items.complete(user, item.id);

      const job = await queue.getJob(leadJobId(item.id));
      expect(job).toBeUndefined();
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
        await scheduler.sync(
          await items.findOne(user.id, item.id),
          user.timezone,
        );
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

    it('retries a failed digest without losing any of its reminders', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'digest retry',
        dueAt: soon(1000).toISOString(),
      });
      await dataSource.query(
        `UPDATE items SET due_at = now() - interval '6 hours' WHERE id = $1`,
        [item.id],
      );
      await scheduler.requestMissedDigest(user.id, 0);
      const job = (await queue.getJob(digestJobId(user.id)))!;
      telegram.offline = true;
      await expect(processor.process(job)).rejects.toThrow('No channel');
      expect((await items.findOne(user.id, item.id)).notifiedAt).toBeNull();
      telegram.offline = false;
      await processor.process(job);
      await processor.process(job);
      expect(telegram.sent).toHaveLength(1);
      expect(telegram.texts[0]).toContain('digest retry');
      expect((await items.findOne(user.id, item.id)).notifiedAt).not.toBeNull();
    });

    it('rolls recurring reminders past all missed dates after a digest', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'harian',
        dueAt: soon(1000).toISOString(),
        recurrence: 'FREQ=DAILY',
      });
      await dataSource.query(
        `UPDATE items SET due_at = date_trunc('second', now()) - interval '3 days 6 hours' WHERE id = $1`,
        [item.id],
      );
      const original = await items.findOne(user.id, item.id);
      await scheduler.requestMissedDigest(user.id, 0);
      const job = (await queue.getJob(digestJobId(user.id)))!;
      await processor.process(job);
      await processor.process(job);

      const series = await items.findOne(user.id, item.id);
      expect(series.notifiedAt).toBeNull();
      expect(series.dueAt!.getTime()).toBeGreaterThan(Date.now());
      expect(series.dueAt!.getTime()).toBeLessThan(Date.now() + 24 * HOUR);
      expect(series.dueAt!.getUTCHours()).toBe(original.dueAt!.getUTCHours());
      const nextJob = (await queue.getJob(reminderJobId(item.id)))!;
      expect(nextJob.data.dueAt).toBe(series.dueAt!.toISOString());
      const [all] = await items.list(user.id, { kind: ['reminder'] });
      expect(all).toHaveLength(2);
      expect(all.find((row) => row.id !== item.id)?.notifiedAt).not.toBeNull();
      expect(telegram.sent).toHaveLength(1);
    });

    it('recovers overdue snoozes without sending snoozes that are still in the future', async () => {
      const missed = await items.create(user, {
        kind: 'reminder',
        title: 'snooze lewat',
        dueAt: soon(1000).toISOString(),
        recurrence: 'FREQ=DAILY',
      });
      const future = await items.create(user, {
        kind: 'reminder',
        title: 'snooze nanti',
        dueAt: soon(1000).toISOString(),
      });
      await dataSource.query(
        `UPDATE items SET status = 'snoozed', due_at = now() - interval '1 day',
          snoozed_until = now() - interval '6 hours' WHERE id = $1`,
        [missed.id],
      );
      await dataSource.query(
        `UPDATE items SET status = 'snoozed', due_at = now() - interval '1 day',
          snoozed_until = now() + interval '6 hours' WHERE id = $1`,
        [future.id],
      );
      await scheduler.requestMissedDigest(user.id, 0);
      await processor.process((await queue.getJob(digestJobId(user.id)))!);
      expect(telegram.texts[0]).toContain('snooze lewat');
      expect(telegram.texts[0]).not.toContain('snooze nanti');
      const series = await items.findOne(user.id, missed.id);
      expect(series.status).toBe('active');
      expect(series.snoozedUntil).toBeNull();
      expect(series.dueAt!.getTime()).toBeGreaterThan(Date.now());
      expect((await items.findOne(user.id, future.id)).notifiedAt).toBeNull();
    });

    it('does not resurrect a recurrence that expired during downtime', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'sudah berakhir',
        dueAt: soon(1000).toISOString(),
        recurrence: 'FREQ=DAILY',
      });
      await dataSource.query(
        `UPDATE items SET due_at = now() - interval '3 days',
          recurrence_until = now() - interval '1 day' WHERE id = $1`,
        [item.id],
      );
      await scheduler.requestMissedDigest(user.id, 0);
      await processor.process((await queue.getJob(digestJobId(user.id)))!);
      expect((await items.findOne(user.id, item.id)).notifiedAt).not.toBeNull();
      expect(await queue.getJob(reminderJobId(item.id))).toBeUndefined();
      expect((await items.list(user.id, {}))[1]).toBe(1);
    });

    it('serializes overlapping due and digest jobs so they deliver only once', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'bersamaan',
        dueAt: soon(1000).toISOString(),
      });
      await dataSource.query(
        `UPDATE items SET due_at = now() - interval '1 minute' WHERE id = $1`,
        [item.id],
      );
      await scheduler.sync(
        await items.findOne(user.id, item.id),
        user.timezone,
      );
      await scheduler.requestMissedDigest(user.id, 0);
      const due = (await queue.getJob(reminderJobId(item.id)))!;
      const digest = (await queue.getJob(digestJobId(user.id)))!;
      await Promise.all([processor.process(due), processor.process(digest)]);
      expect(telegram.sent).toHaveLength(1);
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

      // "Selesai" has to close that occurrence, not the series: the series has
      // already moved to next month, and completing it would roll it on again
      // while the delivered occurrence stayed open for ever.
      const occurrence = all.find((row) => row.id !== item.id)!;
      expect(telegram.sent[0].message.buttons?.[0]?.value).toBe(
        `done:${occurrence.id}`,
      );
    });

    it('rolls back history and due time together when saving the recurrence fails', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'transaksi',
        dueAt: soon(1000).toISOString(),
        recurrence: 'FREQ=DAILY',
      });
      const originalUpdate = ItemsRepository.prototype.update;
      const update = vi
        .spyOn(ItemsRepository.prototype, 'update')
        .mockImplementation(async function (
          this: ItemsRepository,
          owner,
          where,
          patch,
        ) {
          if (where.id === item.id && patch.dueAt)
            throw new Error('database write failed');
          return originalUpdate.call(this, owner, where, patch);
        });
      try {
        await expect(runDueJob(item.id)).rejects.toThrow(
          'database write failed',
        );
        const after = await items.findOne(user.id, item.id);
        expect(after.notifiedAt).toBeNull();
        expect(after.dueAt).toEqual(item.dueAt);
        expect((await items.list(user.id, {}))[1]).toBe(1);
      } finally {
        update.mockRestore();
      }
      // And nothing went out: the series moves on before the message is sent,
      // so a failed write cannot leave a delivered reminder behind it.
      expect(telegram.attempts).toHaveLength(0);
      await runDueJob(item.id);
      expect((await items.list(user.id, {}))[1]).toBe(2);
      expect(telegram.sent).toHaveLength(1);
    });

    it('reschedules a job that is actually locked by a BullMQ worker', async () => {
      const item = await items.create(user, {
        kind: 'reminder',
        title: 'worker nyata',
        dueAt: soon(1000).toISOString(),
        recurrence: 'FREQ=DAILY',
      });
      const dueAt = new Date(Date.now() - 1000).toISOString();
      await dataSource
        .getRepository(Item)
        .update(item.id, { dueAt: new Date(dueAt) });
      await scheduler.cancel(item.id);

      // An isolated queue avoids consuming reminders belonging to a local user.
      const name = `reminder-test-${randomUUID()}`;
      const isolated = new Queue(name, { connection: queue.opts.connection });
      const worker = new Worker(name, undefined, {
        connection: queue.opts.connection,
        autorun: false,
      });
      try {
        await isolated.add(
          REMINDER_DUE_JOB,
          { itemId: item.id, userId: user.id, dueAt },
          { jobId: reminderJobId(item.id), attempts: 3 },
        );
        // One failure on the first occurrence must not consume the next
        // occurrence's retry budget.
        const failedToken = randomUUID();
        const failed = (await worker.getNextJob(failedToken))!;
        await failed.moveToFailed(
          new Error('first occurrence failed'),
          failedToken,
        );
        const token = randomUUID();
        const active = (await worker.getNextJob(token))!;
        expect(await active.isActive()).toBe(true);
        await expect(processor.process(active, token)).rejects.toBeInstanceOf(
          DelayedError,
        );
        const nextJob = (await isolated.getJob(reminderJobId(item.id)))!;
        expect(await nextJob.getState()).toBe('delayed');
        expect(nextJob.data.dueAt).toBe(
          (await items.findOne(user.id, item.id)).dueAt!.toISOString(),
        );
        expect(telegram.sent).toHaveLength(1);

        // Simulate a retry after updateData persisted the new date but the
        // transition to delayed failed: it must not send tomorrow's reminder.
        await nextJob.promote();
        const retryToken = randomUUID();
        const retry = (await worker.getNextJob(retryToken))!;
        await expect(
          processor.process(retry, retryToken),
        ).rejects.toBeInstanceOf(DelayedError);
        expect(await retry.getState()).toBe('delayed');
        expect(telegram.sent).toHaveLength(1);

        // Bring the second occurrence due and fail it three times. It should
        // still receive all three attempts despite the earlier failure.
        const secondDue = new Date(Date.now() - 500).toISOString();
        await dataSource
          .getRepository(Item)
          .update(item.id, { dueAt: new Date(secondDue) });
        await retry.updateData({ ...retry.data, dueAt: secondDue });
        await retry.promote();
        telegram.offline = true;
        for (let attempt = 1; attempt <= 3; attempt += 1) {
          const failureToken = randomUUID();
          const due = (await worker.getNextJob(failureToken))!;
          await expect(processor.process(due, failureToken)).rejects.toThrow(
            'No channel',
          );
          await due.moveToFailed(new Error('channel offline'), failureToken);
          expect(await due.getState()).toBe(attempt < 3 ? 'waiting' : 'failed');
        }
        expect((await items.findOne(user.id, item.id)).notifiedAt).toBeNull();
      } finally {
        await worker.close();
        await isolated.obliterate({ force: true });
        await isolated.close();
      }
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
