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
import { AuditLogService } from '../audit/audit-log.service.js';
import { ChannelLinkingService } from '../channels/channel-linking.service.js';
import {
  canStartTrial,
  canUseWhatsApp,
  trialExpiryFrom,
} from '../users/plan.js';
import { UserPreferencesRepository } from '../users/user-preferences.repository.js';
import { UsersRepository } from '../users/users.repository.js';
import type {
  ChannelSelectionDto,
  ChooseChannelsDto,
  ChoosePlanDto,
  OnboardingStateDto,
  ProactiveConsentDto,
  SurveyDto,
} from './dto/onboarding.dto.js';

/**
 * The four screens of F01 §4, in order: survey, plan, proactive consent,
 * channels. Each is a separate call so closing the tab loses at most one
 * answer, and `users.onboarding_step` records how far the user got.
 */
@Injectable()
export class OnboardingService {
  constructor(
    private readonly users: UsersRepository,
    private readonly preferences: UserPreferencesRepository,
    private readonly channels: ChannelLinkingService,
    private readonly audit: AuditLogService,
  ) {}

  async state(user: User): Promise<OnboardingStateDto> {
    const [preference, links] = await Promise.all([
      this.preferences.find(user.id),
      this.channels.listChannels(user.id),
    ]);

    return {
      completedStep: user.onboardingStep,
      nextStep: nextStep(user.onboardingStep, user.onboardedAt),
      onboardedAt: user.onboardedAt?.toISOString() ?? null,
      plan: user.plan,
      planExpiresAt: user.planExpiresAt?.toISOString() ?? null,
      trialAvailable: canStartTrial(user),
      whatsappAvailable: canUseWhatsApp(user),
      proactiveEnabled: preference?.proactiveEnabled ?? false,
      linkedChannels: links.map((link) => link.channel),
    };
  }

  /** Skipping writes the row anyway, so "answered nothing" and "not asked yet" stay distinct. */
  async saveSurvey(user: User, survey: SurveyDto): Promise<void> {
    await this.preferences.upsert(user.id, {
      useCase: survey.useCase ?? null,
      role: survey.role ?? null,
    });
    await this.users.setOnboardingStep(user.id, 'survey');
  }

  async choosePlan(user: User, choice: ChoosePlanDto): Promise<void> {
    if (choice.plan === 'trial') {
      // F11 §2: one trial per Google account, and deleting the account does
      // not give it back.
      if (!canStartTrial(user)) {
        throw new ConflictException(
          'The 7-day trial has already been used on this account',
        );
      }

      await this.users.startTrial(user.id, trialExpiryFrom());
    }

    await this.users.setOnboardingStep(user.id, 'plan');
  }

  /**
   * F01 §4.4 and 06-privasi-keamanan-pdp.md §3: consent is an active choice,
   * and every change to it is auditable.
   */
  async setProactiveConsent(
    user: User,
    consent: ProactiveConsentDto,
    ipAddress?: string,
  ): Promise<void> {
    await this.preferences.upsert(user.id, {
      proactiveEnabled: consent.enabled,
    });
    await this.users.setOnboardingStep(user.id, 'proactive');
    await this.audit.record({
      userId: user.id,
      actor: 'user',
      action: 'consent_change',
      target: 'proactive_messages',
      metadata: { enabled: consent.enabled, source: 'onboarding' },
      ipAddress,
    });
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
    if (wanted.size === 0) {
      throw new BadRequestException(
        'Pick at least one channel — satsy lives inside a chat',
      );
    }

    if (wanted.has('whatsapp') && !canUseWhatsApp(user)) {
      throw new ForbiddenException(
        'WhatsApp is available on Pro and during the trial',
      );
    }

    const telegram = wanted.has('telegram')
      ? await this.channels.offerTelegram(user.id)
      : null;
    const bothWanted = wanted.has('telegram') && wanted.has('whatsapp');
    const whatsapp =
      wanted.has('whatsapp') && !bothWanted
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
      whatsappDeferred: bothWanted,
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
