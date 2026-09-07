import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CHANNELS, type Channel } from '../../../common/types/channel.type.js';
import {
  SUPPORTED_LOCALES,
  type SupportedLocale,
} from '../../../common/types/locale.type.js';
import { PERSONAS, type Persona } from '../../../database/entities/index.js';

export { SUPPORTED_LOCALES, type SupportedLocale };

export class UserPreferencesDto {
  persona: Persona;
  timezone: string;
  locale: SupportedLocale;
  primaryChannel: Channel;
}

export class UpdateUserPreferencesDto {
  @IsOptional()
  @IsIn(PERSONAS)
  persona?: Persona;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  timezone?: string;

  @IsOptional()
  @IsIn(SUPPORTED_LOCALES)
  locale?: SupportedLocale;

  @IsOptional()
  @IsIn(CHANNELS)
  primaryChannel?: Channel;
}
