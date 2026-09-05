import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsDateString,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ITEM_KINDS, type ItemKind } from '../../../database/entities/index.js';

export class CreateItemDto {
  @IsIn(ITEM_KINDS)
  kind: ItemKind;

  @IsString()
  @MaxLength(500)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(20_000)
  body?: string;

  /** UTC. The user's timezone only matters when displaying and scheduling. */
  @IsOptional()
  @IsDateString()
  dueAt?: string;

  @IsOptional()
  @IsDateString()
  endsAt?: string;

  /** RRULE (RFC 5545), e.g. `FREQ=MONTHLY;BYMONTHDAY=1`. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  recurrence?: string;

  @IsOptional()
  @IsDateString()
  recurrenceUntil?: string;

  /** 1 highest .. 4 lowest. F04 §4.1: inferred from the user's words, never asked. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  priority?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(20)
  @MaxLength(50, { each: true })
  tags?: string[];

  /** The contact item a reminder is about (F03 §4.5). */
  @IsOptional()
  @IsUUID()
  targetContactId?: string;

  /** What the user called them, when no contact item exists yet. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  targetLabel?: string;

  /** The message this came from, so satsy can answer "where did this come from?". */
  @IsOptional()
  @IsUUID()
  sourceMessageId?: string;

  /** Classification confidence when the agent created it, 0..1. */
  @IsOptional()
  @Type(() => Number)
  @Min(0)
  @Max(1)
  confidence?: number;
}
