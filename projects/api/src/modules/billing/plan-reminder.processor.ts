import { Processor, WorkerHost } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import type { Job } from 'bullmq';
import { DataSource } from 'typeorm';
import type { SessionConfig } from '../../config/configuration.js';
import { ChannelLink } from '../../database/entities/index.js';
import { DeliveryService } from '../delivery/delivery.service.js';
import { PLAN_REMINDERS_QUEUE } from '../queue/queue.module.js';
import {
  currentReminderUser,
  reminderKey,
  type PlanReminderJob,
} from './plan-reminder-window.js';

@Processor(PLAN_REMINDERS_QUEUE, { concurrency: 2 })
export class PlanReminderProcessor extends WorkerHost {
  constructor(
    private readonly source: DataSource,
    private readonly delivery: DeliveryService,
    private readonly config: ConfigService,
  ) {
    super();
  }

  async process(job: Job<PlanReminderJob>): Promise<void> {
    await this.send(job.data);
  }

  async send(data: PlanReminderJob, now = new Date()): Promise<void> {
    const user = await currentReminderUser(this.source, data, now);
    if (!user) return;
    const links = await this.source
      .getRepository(ChannelLink)
      .findBy({ userId: user.id, isActive: true });
    const selected =
      links.find((link) => link.channel === user.primaryChannel) ?? links[0];
    if (!selected) return; // Email is queued independently, including accounts without a connector.
    const english = user.locale === 'en-US';
    const tier =
      data.tier === 'small' ? 'Small' : data.tier === 'max' ? 'Max' : 'Pro';
    const date = new Intl.DateTimeFormat(english ? 'en-US' : 'id-ID', {
      timeZone: user.timezone,
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(new Date(data.expiresAt));
    const when =
      data.stage === 'first'
        ? english
          ? 'in 3 days'
          : '3 hari lagi'
        : english
          ? 'today'
          : 'hari ini';
    const renewUrl = new URL(
      '/langganan',
      this.config.getOrThrow<SessionConfig>('session').webAppUrl,
    ).toString();
    await this.delivery.deliver(user, {
      channel: selected.channel,
      text: english
        ? `Your Satsy ${tier} subscription ends ${when} (${date}). Renew at ${renewUrl}. Free includes 0 monthly energy. Dashboard access and existing reminders stay available. This reminder costs no energy.`
        : `Langganan Satsy ${tier} kamu berakhir ${when} (${date}). Perpanjang di ${renewUrl}. Paket Gratis mendapat 0 energy bulanan. Dashboard dan pengingat yang sudah dibuat tetap tersedia. Pengingat ini tidak memakai energy.`,
      idempotencyKey: reminderKey(data),
    });
  }
}
