import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

const MAX_RANGE_DAYS = 90;
const DEFAULT_RANGE_DAYS = 7;

/**
 * Admin app §6.2: every list paginates, every range is bounded.
 *
 * The maximum is not a suggestion. A 5000-row page and a two-year range both
 * run the same query that a seven-day page runs, against the same Postgres
 * the agent is using to answer somebody, and a dashboard nobody is watching
 * is not worth a stalled reply.
 */
export class PaginationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit = 50;

  get offset(): number {
    return (this.page - 1) * this.limit;
  }
}

export class DateRangeDto {
  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;

  /** Clamped rather than rejected: a range that is too wide is a slider that went too far, not an attack. */
  resolve(now = new Date()): { from: Date; to: Date } {
    const to = this.to ? new Date(this.to) : now;
    const fallbackFrom = new Date(
      to.getTime() - DEFAULT_RANGE_DAYS * 86_400_000,
    );
    const requestedFrom = this.from ? new Date(this.from) : fallbackFrom;
    const earliest = new Date(to.getTime() - MAX_RANGE_DAYS * 86_400_000);

    return { from: requestedFrom < earliest ? earliest : requestedFrom, to };
  }
}

export class RangeQueryDto extends DateRangeDto {}

/** Every write carries why it happened. An action with no reason is an action nobody can review. */
export class ReasonDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason: string;
}

export class GrantPlanDto extends ReasonDto {
  @IsIn(['free', 'small', 'pro', 'max'])
  plan: 'free' | 'small' | 'pro' | 'max';

  /** Days added from now, or from the current expiry when one is still running. */
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(3650)
  days: number;
}

export class DeleteUserDto extends ReasonDto {
  @IsString()
  confirmEmail: string;
}

export class UserFilterDto extends PaginationDto {
  @IsOptional()
  @IsString()
  @MaxLength(200)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  q?: string;

  @IsOptional()
  @IsIn(['free', 'small', 'pro', 'max'])
  plan?: 'free' | 'small' | 'pro' | 'max';

  @IsOptional()
  @IsIn(['telegram', 'whatsapp'])
  channel?: 'telegram' | 'whatsapp';

  @IsOptional()
  @IsIn(['true', 'false'])
  onboarded?: 'true' | 'false';

  @IsOptional()
  @IsIn(['true', 'false'])
  paused?: 'true' | 'false';

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class PaymentFilterDto extends PaginationDto {
  @IsOptional()
  @IsIn(['pending', 'paid', 'failed', 'expired', 'refunded'])
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  method?: string;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class AuditFilterDto extends PaginationDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  actor?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  action?: string;

  @IsOptional()
  @IsUUID()
  userId?: string;

  @IsOptional()
  @IsISO8601()
  from?: string;

  @IsOptional()
  @IsISO8601()
  to?: string;
}

export class QueueJobsDto extends PaginationDto {
  // `paused` is a property of the queue, not of a job, so it is absent here.
  @IsOptional()
  @IsIn(['waiting', 'active', 'delayed', 'failed', 'completed'])
  state: 'waiting' | 'active' | 'delayed' | 'failed' | 'completed' = 'failed';
}

export class AiCostQueryDto extends DateRangeDto {
  @IsOptional()
  @IsIn(['day', 'model'])
  groupBy: 'day' | 'model' = 'day';
}
