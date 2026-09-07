import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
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

  @IsOptional()
  @IsEmail()
  @MaxLength(320)
  contactEmail?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  contactPhone?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  contactCompany?: string | null;

  /** UTC. The user's timezone only matters when displaying and scheduling. */
  @IsOptional()
  @IsDateString()
  dueAt?: string | null;

  @IsOptional()
  @IsDateString()
  endsAt?: string | null;

  @IsOptional()
  @IsBoolean()
  allDay?: boolean;

  /**
   * RRULE (RFC 5545), e.g. `FREQ=DAILY`, `FREQ=WEEKLY;BYDAY=MO,TH`,
   * `FREQ=MONTHLY;BYMONTHDAY=25`. `null` on an update drops the repetition and
   * leaves a one-off behind — the only way the dashboard can turn "setiap
   * hari" back into a single reminder.
   */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  recurrence?: string | null;

  /** The last day the rule may produce an occurrence. */
  @IsOptional()
  @IsDateString()
  recurrenceUntil?: string | null;

  /** Minutes before `dueAt` for the heads-up. Null or absent means none. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(10_080)
  leadMinutes?: number | null;

  /** 1 highest .. 4 lowest. F04 §4.1: inferred from the user's words, never asked. */
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(4)
  priority?: number;

  @IsOptional()
  @IsInt()
  sortOrder?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(20)
  @MaxLength(50, { each: true })
  tags?: string[];

  /** The contact item a reminder is about (F03 §4.5). */
  @IsOptional()
  @IsUUID()
  targetContactId?: string | null;

  /** What the user called them, when no contact item exists yet. */
  @IsOptional()
  @IsString()
  @MaxLength(200)
  targetLabel?: string | null;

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
