import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsInt, IsOptional, IsString, MaxLength, Min } from 'class-validator';

export class CreateBudgetDto {
  @ApiProperty({ example: '2026-09-01' }) @IsDateString() periodStart: string;
  @ApiProperty({ example: '2026-09-30' }) @IsDateString() periodEnd: string;
  @ApiProperty({ example: 2000000 }) @IsInt() @Min(1) limitIdr: number;
  @ApiPropertyOptional({ example: 'makanan' }) @IsOptional() @IsString() @MaxLength(60) category?: string;
}
