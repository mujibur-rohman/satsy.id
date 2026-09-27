import {
  Controller,
  Body,
  BadRequestException,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { GroupsService } from './groups.service.js';

@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Post('activation')
  activate(@CurrentUser() user: User, @Body() body?: { channel?: string }) {
    const channel = body?.channel ?? 'telegram';
    if (channel !== 'telegram' && channel !== 'whatsapp')
      throw new BadRequestException('Kanal grup tidak dikenal.');
    return this.groups.requestActivation(user, channel);
  }

  @Get()
  list(@CurrentUser() user: User) {
    return this.groups.list(user.id);
  }

  @Get(':id/items')
  items(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.groups.items(user.id, id);
  }

  @Delete(':id')
  leave(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.groups.leaveOwned(user.id, id);
  }
}
