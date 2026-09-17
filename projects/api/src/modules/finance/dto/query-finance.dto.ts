import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import {
  FINANCIAL_TYPES,
  FINANCIAL_STATUSES,
  type FinancialStatus,
  type FinancialType,
} from '../../../database/entities/index.js';

export class QueryFinanceDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;
  @ApiPropertyOptional({ enum: FINANCIAL_TYPES })
  @IsOptional()
  @IsEnum(FINANCIAL_TYPES)
  type?: FinancialType;
  @ApiPropertyOptional({ enum: FINANCIAL_STATUSES })
  @IsOptional()
  @IsEnum(FINANCIAL_STATUSES)
  status?: FinancialStatus;
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  search?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
