import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CHANNELS, type Channel } from '../../../common/types/channel.type.js';
import { PERSONAS, type Persona } from '../../../database/entities/index.js';

export const SUPPORTED_LOCALES = ['id-ID'] as const;
export type SupportedLocale = (typeof SUPPORTED_LOCALES)[number];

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
