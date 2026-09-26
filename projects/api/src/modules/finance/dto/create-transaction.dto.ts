import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  Matches,
} from 'class-validator';
import {
  FINANCIAL_TYPES,
  type FinancialType,
} from '../../../database/entities/index.js';

export class CreateTransactionDto {
  @ApiProperty({ enum: FINANCIAL_TYPES })
  @IsEnum(FINANCIAL_TYPES)
  type: FinancialType;
  @ApiProperty({ example: 45000 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  amountIdr: number;
  @ApiProperty({ example: '2026-09-17T12:00:00.000Z' })
  @IsDateString({ strict: true })
  @Matches(/T.*(?:Z|[+-]\d{2}:\d{2})$/)
  occurredAt: string;
  @ApiPropertyOptional({ example: 'Makanan' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  merchant?: string;
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
  @ApiPropertyOptional({ example: 'makanan' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;
  @ApiPropertyOptional({ example: 'GoPay' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  paymentSource?: string;
}
