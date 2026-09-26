import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export class CreateBudgetDto {
  @ApiProperty({ enum: ['daily', 'weekly', 'monthly'] })
  @IsEnum(['daily', 'weekly', 'monthly'])
  cadence: 'daily' | 'weekly' | 'monthly';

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
}
