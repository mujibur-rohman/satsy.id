import { IsOptional, IsString, MaxLength } from 'class-validator';

export class StartSignInDto {
  /**
   * The browser's own timezone, from
   * `Intl.DateTimeFormat().resolvedOptions().timeZone`. Sent by the sign-in
   * button so WIB, WITA and WIT are told apart without asking (F01 §4.1).
   * An unknown value is ignored rather than rejected.
   */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  timezone?: string;
}
