import { Module } from '@nestjs/common';
import { UsageService } from './usage.service.js';
import { UsageController } from './usage.controller.js';
@Module({
  providers: [UsageService],
  controllers: [UsageController],
  exports: [UsageService],
})
export class UsageModule {}
