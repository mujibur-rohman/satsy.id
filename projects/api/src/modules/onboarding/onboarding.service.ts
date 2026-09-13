import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import type { Channel } from '../../common/types/channel.type.js';
import {
  ONBOARDING_STEPS,
  type OnboardingStep,
  type User,
} from '../../database/entities/index.js';
import { ChannelLinkingService } from '../channels/channel-linking.service.js';
import {
  canStartTrial,
  canUseWhatsApp,
  planTier,
  trialExpiryFrom,
} from '../users/plan.js';
import { UserPreferencesRepository } from '../users/user-preferences.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type {
  ChannelSelectionDto,
  ChooseChannelsDto,
  ChoosePlanDto,
  OnboardingStateDto,
  SurveyDto,
} from './dto/onboarding.dto.js';

/**
 * The three screens of F01 §4, in order: survey, plan, channels. Each is a
 * separate call so closing the tab loses at most one answer, and
 * `users.onboarding_step` records how far the user got.
 */
@Injectable()
export class OnboardingService {
  constructor(
    private readonly users: UsersRepository,
    private readonly preferences: UserPreferencesRepository,
    private readonly channels: ChannelLinkingService,
  ) {}

  async state(user: User): Promise<OnboardingStateDto> {
    const links = await this.channels.listChannels(user.id);

    return {
      completedStep: user.onboardingStep,
      nextStep: nextStep(user.onboardingStep, user.onboardedAt),
      onboardedAt: user.onboardedAt?.toISOString() ?? null,
      plan: user.plan,
      planExpiresAt: user.planExpiresAt?.toISOString() ?? null,
      trialAvailable: canStartTrial(user),
      whatsappAvailable: canUseWhatsApp(user),
      linkedChannels: links.map((link) => link.channel),
    };
  }

  /** Skipping writes the row anyway, so "answered nothing" and "not asked yet" stay distinct. */
  async saveSurvey(user: User, survey: SurveyDto): Promise<void> {
    await this.preferences.upsert(user.id, {
      needs: survey.needs ?? [],
      persona: survey.persona ?? 'ramah',
    });
    await this.users.setOnboardingStep(user.id, 'survey');
  }

  async choosePlan(user: User, choice: ChoosePlanDto): Promise<void> {
    if (choice.plan === 'trial') {
      // F11 §2: one trial per Google account, and deleting the account does
      // not give it back.
      if (!canStartTrial(user)) {
        throw new ConflictException(API_ERRORS.trialAlreadyUsed);
      }

      await this.users.startTrial(user.id, trialExpiryFrom());
    }

    // Checkout came first and already wrote the plan. A trial resolves to
    // `pro` too, so the stored plan is checked rather than the tier alone.
    if (
      choice.plan === 'paid' &&
      !(['pro', 'max'].includes(user.plan) && planTier(user) !== 'free')
    ) {
      throw new ConflictException(API_ERRORS.planNotPaid);
    }

    await this.users.setOnboardingStep(user.id, 'plan');
  }

  /**
   * The last screen. Finishing it is what "onboarded" means — the links
   * themselves happen afterwards, in Telegram and in WhatsApp.
   */
  async chooseChannels(
    user: User,
    choice: ChooseChannelsDto,
  ): Promise<ChannelSelectionDto> {
    const wanted = new Set<Channel>(choice.channels);

    // F01 §5: satsy lives inside a chat, so an account with no channel is an
    // account that cannot be used at all.
    if (choice.channels.length !== 1 || wanted.size !== 1) {
      throw new BadRequestException('Pilih tepat satu kanal aktif: Telegram atau WhatsApp.');
    }

    if (wanted.has('whatsapp') && !canUseWhatsApp(user)) {
      throw new ForbiddenException(API_ERRORS.whatsappNeedsPro);
    }

    const telegram = wanted.has('telegram')
      ? await this.channels.offerTelegram(user.id)
      : null;
    const whatsapp =
      wanted.has('whatsapp')
        ? await this.channels.offerWhatsApp(user)
        : null;

    await this.users.setOnboardingStep(user.id, 'channels');
    await this.users.markOnboarded(user.id);

    return {
      telegram: telegram && {
        ...telegram,
        expiresAt: telegram.expiresAt.toISOString(),
      },
      whatsapp: whatsapp && {
        ...whatsapp,
        expiresAt: whatsapp.expiresAt.toISOString(),
      },
      whatsappDeferred: false,
    };
  }
}

function nextStep(
  completed: OnboardingStep | null,
  onboardedAt: Date | null,
): OnboardingStep | null {
  if (onboardedAt) {
    return null;
  }

  const index = completed ? ONBOARDING_STEPS.indexOf(completed) : -1;

  return ONBOARDING_STEPS[index + 1] ?? null;
}
