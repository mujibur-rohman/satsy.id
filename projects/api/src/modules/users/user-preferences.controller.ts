import { Body, Controller, Get, Patch } from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import {
  UpdateUserPreferencesDto,
  UserPreferencesDto,
} from './dto/user-preferences.dto.js';
import { UserPreferencesService } from './user-preferences.service.js';

@ApiTags('users')
@ApiCookieAuth('session')
@Controller('users/preferences')
export class UserPreferencesController {
  constructor(private readonly preferences: UserPreferencesService) {}

  @Get()
  @ApiOperation({ summary: 'Current persona, timezone and delivery defaults' })
  @ApiOkResponse({ type: UserPreferencesDto })
  get(@CurrentUser() user: User): Promise<UserPreferencesDto> {
    return this.preferences.get(user);
  }

  @Patch()
  @ApiOperation({ summary: 'Update preferences and reschedule local times' })
  @ApiOkResponse({ type: UserPreferencesDto })
  update(
    @CurrentUser() user: User,
    @Body() body: UpdateUserPreferencesDto,
  ): Promise<UserPreferencesDto> {
    return this.preferences.update(user, body);
  }
}
