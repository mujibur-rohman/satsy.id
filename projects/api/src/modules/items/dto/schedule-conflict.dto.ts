import { IsDateString, IsOptional, IsUUID } from 'class-validator';
import type { Item } from '../../../database/entities/index.js';
import { ItemDto, toItemDto } from './item.dto.js';

export class ScheduleConflictsQueryDto {
  @IsDateString()
  startsAt: string;

  @IsDateString()
  endsAt: string;

  @IsOptional()
  @IsUUID()
  excludeId?: string;
}

export class ScheduleConflictDto {
  id: string;
  title: string;
  dueAt: string;
  endsAt: string;
  allDay: boolean;
}

export class ScheduleConflictPageDto {
  conflicts: ScheduleConflictDto[];
  total: number;
}

export class ItemMutationDto extends ItemDto {
  conflicts: ScheduleConflictDto[];
}

export function toScheduleConflictDto(item: Item): ScheduleConflictDto {
  return {
    id: item.id,
    title: item.title,
    dueAt: item.dueAt!.toISOString(),
    endsAt: item.endsAt!.toISOString(),
    allDay: item.allDay,
  };
}

export function toItemMutationDto(
  item: Item,
  conflicts: Item[],
): ItemMutationDto {
  return {
    ...toItemDto(item),
    conflicts: conflicts.map(toScheduleConflictDto),
  };
}
