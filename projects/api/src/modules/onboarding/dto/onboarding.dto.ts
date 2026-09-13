import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
} from 'class-validator';
import { CHANNELS, type Channel } from '../../../common/types/channel.type.js';
import type { OnboardingStep } from '../../../database/entities/index.js';
import {
  ONBOARDING_NEEDS,
  PERSONAS,
  type OnboardingNeed,
  type Persona,
} from '../../../database/entities/index.js';
import type {
  TelegramLinkOfferDto,
  WhatsAppLinkOfferDto,
} from '../../channels/dto/channel-link.dto.js';

/** Both questions are skippable, so both fields are optional (F01 §4.2). */
export class SurveyDto {
  @IsOptional()
  @IsArray()
  @ArrayUnique()
  @ArrayMaxSize(4)
  @IsIn(ONBOARDING_NEEDS, { each: true })
  needs?: OnboardingNeed[];

  @IsOptional()
  @IsIn(PERSONAS)
  persona?: Persona;
}

export class ChoosePlanDto {
  /**
   * `trial` starts the 7 days; there is no payment step for it (F11 §2).
   * `paid` only moves the screen along — the plan itself was already granted
   * by checkout, so it is refused for an account that has not paid.
   */
  @IsIn(['free', 'trial', 'paid'])
  plan: 'free' | 'trial' | 'paid';
}

export class ChooseChannelsDto {
  @ArrayMinSize(1)
  @ArrayMaxSize(1)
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
