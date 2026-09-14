import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import {
  CalendarConnection,
  CalendarEventLink,
  Item,
} from '../../database/entities/index.js';
import { AuthModule } from '../auth/auth.module.js';
import { MailModule } from '../mail/mail.module.js';
import { UsersModule } from '../users/users.module.js';
import { QueueModule } from '../queue/queue.module.js';
import { RemindersModule } from '../reminders/reminders.module.js';
import { CalendarConnectionsRepository } from './calendar-connections.repository.js';
import { CalendarController } from './calendar.controller.js';
import { CalendarService } from './calendar.service.js';
import { CalendarTokenService } from './calendar-token.service.js';
import { CalendarSyncRepository } from './calendar-sync.repository.js';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service.js';
import { CalendarQueue } from './calendar-queue.service.js';
import { CalendarOutboundRepository } from './calendar-outbound.repository.js';
import { CalendarOutboundService } from './calendar-outbound.service.js';

@Module({
  imports: [
    TypeOrmModule.forFeature([CalendarConnection, CalendarEventLink, Item]),
    AuthModule,
    MailModule,
    UsersModule,
    QueueModule,
    RemindersModule,
  ],
  controllers: [CalendarController],
  providers: [
    CalendarConnectionsRepository,
    CalendarService,
    CalendarTokenService,
    CalendarSyncRepository,
    GoogleCalendarOAuthService,
    CalendarQueue,
    CalendarOutboundRepository,
    CalendarOutboundService,
  ],
  exports: [CalendarService, CalendarConnectionsRepository, CalendarQueue],
})
export class CalendarModule {}
