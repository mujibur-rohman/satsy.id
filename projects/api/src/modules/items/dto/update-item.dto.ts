import { PartialType, PickType } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional } from 'class-validator';
import {
  ITEM_STATUSES,
  type ItemStatus,
} from '../../../database/entities/index.js';
import { CreateItemDto } from './create-item.dto.js';

/**
 * `kind` is editable: 03-model-data.md keeps one table precisely so that
 * "turn this note into a task" is an UPDATE and not a data move.
 */
export class UpdateItemDto extends PartialType(
  PickType(CreateItemDto, [
    'kind',
    'title',
    'body',
    'dueAt',
    'endsAt',
    'allDay',
    'recurrence',
    'recurrenceUntil',
    'leadMinutes',
    'priority',
    'sortOrder',
    'tags',
    'targetContactId',
    'targetLabel',
  ] as const),
) {
  @IsOptional()
  @IsIn(ITEM_STATUSES)
  status?: ItemStatus;
}

export class SnoozeItemDto {
  /** F03 §4.2: the same item comes back later; no new item is created. */
  @IsDateString()
  until: string;
}
