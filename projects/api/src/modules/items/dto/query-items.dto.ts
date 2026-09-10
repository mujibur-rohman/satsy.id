import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { IsUUID } from 'class-validator';
import {
  ITEM_KINDS,
  ITEM_STATUSES,
  type ItemKind,
  type ItemStatus,
} from '../../../database/entities/index.js';

const csv = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.split(',').filter(Boolean) : value;

/** Query strings carry `?overlaps=true`, not a JSON boolean. */
const flag = ({ value }: { value: unknown }): unknown =>
  value === 'true' || value === '1' ? true : value === 'false' || value === '0' ? false : value;

export class QueryItemsDto {
  @IsOptional()
  @Transform(csv)
  @IsArray()
  @IsIn(ITEM_KINDS, { each: true })
  kind?: ItemKind[];

  /** Defaults to active and snoozed — the things still asking for attention. */
  @IsOptional()
  @Transform(csv)
  @IsArray()
  @IsIn(ITEM_STATUSES, { each: true })
  status?: ItemStatus[];

  /** Matches items carrying any of these tags. */
  @IsOptional()
  @Transform(csv)
  @IsArray()
  @IsString({ each: true })
  tags?: string[];

  @IsOptional()
  @IsDateString()
  dueAfter?: string;

  @IsOptional()
  @IsDateString()
  dueBefore?: string;

  @IsOptional()
  @IsDateString()
  completedAfter?: string;

  /**
   * Widen the `dueAfter`/`dueBefore` window from "starts inside it" to
   * "runs through it". A calendar grid asks the second question: a trip that
   * began last Thursday still belongs on today's column, and filtering on
   * `due_at` alone drops it from every day but the first.
   *
   * Needs both bounds; on its own it does nothing.
   */
  @IsOptional()
  @Transform(flag)
  @IsBoolean()
  overlaps?: boolean;

  /** Substring of the title or body. Full semantic search is F06. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

/**
 * The tag cloud behind a filter dropdown. Scoped the same way the list is, so
 * "kategori" in the calendar toolbar can never offer a tag whose items the
 * grid would then refuse to show.
 */
export class QueryItemTagsDto {
  @IsOptional()
  @Transform(csv)
  @IsArray()
  @IsIn(ITEM_KINDS, { each: true })
  kind?: ItemKind[];

  @IsOptional()
  @Transform(csv)
  @IsArray()
  @IsIn(ITEM_STATUSES, { each: true })
  status?: ItemStatus[];
}

export class BulkItemsDto {
  @Transform(csv)
  @IsArray()
  @IsString({ each: true })
  ids: string[];

  /** The three bulk actions the dashboard's item list offers (F10 §5). */
  @IsIn(['complete', 'delete', 'priority'])
  action: 'complete' | 'delete' | 'priority';

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(4)
  priority?: number;
}

export const TASK_BOARD_STATUSES = ['active', 'in_progress', 'done'] as const;
export type TaskBoardStatus = (typeof TASK_BOARD_STATUSES)[number];

export class TaskBoardMoveDto {
  @IsUUID()
  id: string;

  @IsIn(TASK_BOARD_STATUSES)
  status: TaskBoardStatus;

  @Type(() => Number)
  @IsInt()
  @Min(0)
  sortOrder: number;
}

export class ReorderTasksDto {
  @IsArray()
  @ArrayMaxSize(600)
  @ValidateNested({ each: true })
  @Type(() => TaskBoardMoveDto)
  tasks: TaskBoardMoveDto[];
}
