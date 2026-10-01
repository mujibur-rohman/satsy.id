import { Module } from '@nestjs/common';
import { VisitsService } from './visits.service.js';
import {
  VisitIngestController,
  VisitIngestGuard,
} from './visits.controller.js';

@Module({
  controllers: [VisitIngestController],
  providers: [VisitsService, VisitIngestGuard],
  exports: [VisitsService],
})
export class VisitsModule {}
