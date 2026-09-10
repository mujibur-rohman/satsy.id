import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { SchedulerAppModule } from './scheduler.module.js';

/**
 * The scheduler process (02-arsitektur-teknis.md §6).
 *
 * Due reminders are delayed jobs, so more than one instance is safe — BullMQ
 * hands each job to exactly one worker. The daily rituals of F08 are not, and
 * will need a single instance or a leader election when they arrive.
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.createApplicationContext(SchedulerAppModule);

  app.enableShutdownHooks();

  new Logger('Scheduler').log('Reminder and calendar scheduler started');
}

await bootstrap();
