import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiForbiddenResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { CreateItemDto } from './dto/create-item.dto.js';
import {
  ItemDto,
  ItemNavigationCountsDto,
  ItemPageDto,
  ItemTagPageDto,
  toItemDto,
} from './dto/item.dto.js';
import {
  BulkItemsDto,
  QueryItemsDto,
  QueryItemTagsDto,
  ReorderTasksDto,
} from './dto/query-items.dto.js';
import { SnoozeItemDto, UpdateItemDto } from './dto/update-item.dto.js';
import {
  ItemMutationDto,
  ScheduleConflictPageDto,
  ScheduleConflictsQueryDto,
  toItemMutationDto,
  toScheduleConflictDto,
} from './dto/schedule-conflict.dto.js';
import { ItemsService } from './items.service.js';

/**
 * Reminders, tasks, events and contacts share one table and therefore
 * one controller (03-model-data.md §items).
 */
@ApiTags('items')
@ApiCookieAuth('session')
@ApiNotFoundResponse({
  description: 'No such item, or it belongs to another account',
})
@Controller('items')
export class ItemsController {
  constructor(private readonly items: ItemsService) {}

  @Post()
  @ApiOperation({ summary: 'Create an item' })
  @ApiCreatedResponse({ type: ItemMutationDto })
  @ApiForbiddenResponse({ description: 'The free plan reminder limit is full' })
  async create(
    @CurrentUser() user: User,
    @Body() body: CreateItemDto,
  ): Promise<ItemMutationDto> {
    const item = await this.items.create(user, body);
    const conflicts = await this.items.conflictsFor(user.id, item);
    return toItemMutationDto(item, conflicts);
  }

  @Get()
  @ApiOperation({ summary: 'List items — defaults to the ones still open' })
  @ApiOkResponse({ type: ItemPageDto })
  async list(
    @CurrentUser() user: User,
    @Query() query: QueryItemsDto,
  ): Promise<ItemPageDto> {
    const [items, total] = await this.items.list(user.id, query);

    return {
      items: items.map(toItemDto),
      total,
      limit: query.limit ?? items.length,
      offset: query.offset ?? 0,
    };
  }

  @Get('navigation-counts')
  @ApiOperation({ summary: 'Counts shown in the dashboard navigation' })
  @ApiOkResponse({ type: ItemNavigationCountsDto })
  navigationCounts(
    @CurrentUser() user: User,
  ): Promise<ItemNavigationCountsDto> {
    return this.items.navigationCounts(user);
  }

  @Get('conflicts')
  @ApiOperation({ summary: 'Find events overlapping a proposed interval' })
  @ApiOkResponse({ type: ScheduleConflictPageDto })
  async conflicts(
    @CurrentUser() user: User,
    @Query() query: ScheduleConflictsQueryDto,
  ): Promise<ScheduleConflictPageDto> {
    const conflicts = await this.items.findScheduleConflicts(
      user.id,
      new Date(query.startsAt),
      new Date(query.endsAt),
      query.excludeId,
    );
    return {
      conflicts: conflicts.map(toScheduleConflictDto),
      total: conflicts.length,
    };
  }

  @Get('tags')
  @ApiOperation({ summary: 'Tags this account uses, most used first' })
  @ApiOkResponse({ type: ItemTagPageDto })
  async tags(
    @CurrentUser() user: User,
    @Query() query: QueryItemTagsDto,
  ): Promise<ItemTagPageDto> {
    return { tags: await this.items.tags(user.id, query) };
  }

  @Get(':id')
  @ApiOperation({ summary: 'One item' })
  @ApiOkResponse({ type: ItemDto })
  async findOne(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ItemDto> {
    return toItemDto(await this.items.findOne(user.id, id));
  }

  @Patch('tasks/board')
  @ApiOperation({ summary: 'Persist task Kanban columns and ordering' })
  @ApiOkResponse({ description: 'How many task positions were persisted' })
  reorderTasks(
    @CurrentUser() user: User,
    @Body() body: ReorderTasksDto,
  ): Promise<{ affected: number }> {
    return this.items.reorderTasks(user.id, body);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Change an item, including its kind and schedule',
  })
  @ApiOkResponse({ type: ItemMutationDto })
  async update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateItemDto,
  ): Promise<ItemMutationDto> {
    const item = await this.items.update(user.id, id, body);
    const conflicts = await this.items.conflictsFor(user.id, item);
    return toItemMutationDto(item, conflicts);
  }

  @Post(':id/complete')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Mark done — a recurring item rolls to its next occurrence',
  })
  @ApiOkResponse({ type: ItemDto })
  async complete(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ItemDto> {
    return toItemDto(await this.items.complete(user.id, id));
  }

  @Post(':id/snooze')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Push an item to a later time' })
  @ApiOkResponse({ type: ItemDto })
  async snooze(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SnoozeItemDto,
  ): Promise<ItemDto> {
    return toItemDto(await this.items.snooze(user.id, id, body));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({
    summary: 'Soft delete — recoverable, because chat has no undo button',
  })
  @ApiNoContentResponse()
  remove(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.items.remove(user.id, id);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Undo a delete' })
  @ApiNoContentResponse()
  restore(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.items.restore(user.id, id);
  }

  @Post('bulk')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Complete, delete or reprioritise many items at once',
  })
  @ApiOkResponse({ description: 'How many items the action reached' })
  bulk(
    @CurrentUser() user: User,
    @Body() body: BulkItemsDto,
  ): Promise<{ affected: number }> {
    return this.items.bulk(user.id, body);
  }
}
