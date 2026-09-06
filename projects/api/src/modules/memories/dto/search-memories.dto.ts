import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';

export class SearchMemoriesDto {
  /** What the user typed. Empty is not a search, it is a mistake. */
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  // Checked after the trim, so a query of three spaces is refused rather than
  // sent to the embedding model to be charged for.
  @MinLength(1)
  @MaxLength(500)
  q: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number;
}
