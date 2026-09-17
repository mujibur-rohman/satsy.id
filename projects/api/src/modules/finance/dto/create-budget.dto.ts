import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';

export class CreateBudgetDto {
  @ApiProperty({ example: '2026-09-01' })
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  periodStart: string;
  @ApiProperty({ example: '2026-09-30' })
  @IsDateString({ strict: true })
  @Matches(/^\d{4}-\d{2}-\d{2}$/)
  periodEnd: string;
  @ApiProperty({ example: 2000000 })
  @IsInt()
  @Min(1)
  @Max(2147483647)
  limitIdr: number;
  @ApiPropertyOptional({ example: 'makanan' })
  @IsOptional()
  @IsString()
  @MaxLength(60)
  category?: string;
  @ApiPropertyOptional() @ValidateIf((_object, value) => value !== undefined) @IsBoolean() repeatMonthly?: boolean;
}
