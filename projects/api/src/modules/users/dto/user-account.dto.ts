import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';

export const DISPLAY_NAME_MAX = 100;

const trimmed = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

export class UserAccountDto {
  email: string;
  displayName: string | null;
}

export class UpdateUserAccountDto {
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(DISPLAY_NAME_MAX)
  displayName: string;
}
