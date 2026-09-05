import {
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsOptional,
} from 'class-validator';
import { CHANNELS, type Channel } from '../../../common/types/channel.type.js';
import type { OnboardingStep } from '../../../database/entities/index.js';
import {
  USE_CASES,
  USER_ROLES,
  type UseCase,
  type UserRole,
} from '../../../database/entities/index.js';
import type {
  TelegramLinkOfferDto,
  WhatsAppLinkOfferDto,
} from '../../channels/dto/channel-link.dto.js';

/** Both questions are skippable, so both fields are optional (F01 §4.2). */
export class SurveyDto {
  @IsOptional()
  @IsIn(USE_CASES)
  useCase?: UseCase;

  @IsOptional()
  @IsIn(USER_ROLES)
  role?: UserRole;
}

export class ChoosePlanDto {
  /** `trial` starts the 7 days; there is no payment step here (F11 §2). */
  @IsIn(['free', 'trial'])
  plan: 'free' | 'trial';
}

export class ProactiveConsentDto {
  @IsBoolean()
  enabled: boolean;
}

export class ChooseChannelsDto {
  @IsArray()
  @ArrayUnique()
  @IsIn(CHANNELS, { each: true })
  channels: Channel[];
}

export class OnboardingStateDto {
  /** Last screen the user finished, null before the first one. */
  completedStep: OnboardingStep | null;
  nextStep: OnboardingStep | null;
  onboardedAt: string | null;
  plan: string;
  planExpiresAt: string | null;
  trialAvailable: boolean;
  whatsappAvailable: boolean;
  proactiveEnabled: boolean;
  linkedChannels: Channel[];
}

export class ChannelSelectionDto {
  /** Issued first, because the deep link is instant (F01 §4.5). */
  telegram: TelegramLinkOfferDto | null;
  whatsapp: WhatsAppLinkOfferDto | null;
  /**
   * True when the user asked for both. F01 §4.5 holds the WhatsApp offer back
   * until the first capture succeeds, and a 15-minute code issued now would be
   * dead by then.
   */
  whatsappDeferred: boolean;
}
