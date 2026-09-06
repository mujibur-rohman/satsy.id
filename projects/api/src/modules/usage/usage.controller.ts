import { Controller, Get } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { UsageService } from './usage.service.js';
@ApiTags('usage')
@ApiCookieAuth('session')
@Controller('usage')
export class UsageController {
  constructor(private readonly usage: UsageService) {}
  @Get() get(@CurrentUser() user: User) {
    return this.usage.summary(user);
  }
}
