import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { SUPPORTED_LOCALES } from '../../../common/types/locale.type.js';
import type { SupportedLocale } from '../../../common/types/locale.type.js';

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

  /** Public web locale, signed into OAuth state and used for new accounts. */
  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  locale?: SupportedLocale;
}
