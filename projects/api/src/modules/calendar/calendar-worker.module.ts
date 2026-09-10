import { Module } from '@nestjs/common';
import { CalendarModule } from './calendar.module.js';
import { CalendarProcessor } from './calendar.processor.js';
import { CalendarRecovery } from './calendar.recovery.js';

@Module({
  imports: [CalendarModule],
  providers: [CalendarProcessor, CalendarRecovery],
})
export class CalendarWorkerModule {}
