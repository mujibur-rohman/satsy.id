import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { User } from '../../database/entities/index.js';
import type { SessionConfig } from '../../config/configuration.js';
import {
  supportedLocale,
  type SupportedLocale,
} from '../../common/types/locale.type.js';
import { mailMessage } from '../mail/mail-job.js';
import { MailQueue } from '../mail/mail-queue.service.js';
import { welcomeEmail } from '../mail/templates/satsy-emails.js';
import {
  UsersRepository,
  type GoogleProfile,
} from '../users/users.repository.js';
import { GoogleOAuthService } from './google-oauth.service.js';
import { SessionService } from './session.service.js';

const DEFAULT_TIMEZONE = 'Asia/Jakarta';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly session: SessionConfig;

  constructor(
    private readonly google: GoogleOAuthService,
    private readonly sessions: SessionService,
    private readonly users: UsersRepository,
    private readonly mail: MailQueue,
    config: ConfigService,
  ) {
    this.session = config.getOrThrow<SessionConfig>('session');
  }

  /** Step one: carry browser defaults through Google in signed state. */
  startSignIn(
    timezone: string | undefined,
    locale: SupportedLocale | undefined,
  ): string {
    const state = this.sessions.issueState(
      this.normaliseTimezone(timezone),
      supportedLocale(locale ?? 'id-ID'),
    );

    return this.google.consentUrl(state);
  }

  /** Step two: the browser comes back with a code. Returns the signed-in user. */
  async completeSignIn(code: string, state: string): Promise<User> {
    const { timezone, locale } = this.sessions.readState(state);
    const profile = await this.google.profileFromCode(code);

    return this.upsert(profile, timezone, locale);
  }

  /**
   * Where the browser goes next. The API does not know the dashboard's route
   * table, so it hands back the two facts the web app routes on and lets it
   * decide.
   */
  landingUrl(user: User): string {
    const url = new URL(this.session.webAppUrl);
    url.searchParams.set('signed_in', '1');
    url.searchParams.set('onboarded', user.onboardedAt ? '1' : '0');

    return url.toString();
  }

  failureUrl(reason: string): string {
    const url = new URL(this.session.webAppUrl);
    url.searchParams.set('auth_error', reason);

    return url.toString();
  }

  private async upsert(
    profile: GoogleProfile,
    timezone: string,
    locale: SupportedLocale,
  ): Promise<User> {
    const existing = await this.users.findByGoogleSub(profile.googleSub);

    if (!existing) {
      this.logger.log(
        `New account for google_sub ending ${profile.googleSub.slice(-6)}`,
      );

      const created = await this.users.create(profile, timezone, locale);
      await this.sendWelcome(created);

      return created;
    }

    // The timezone is deliberately not refreshed: the user may have moved it
    // on purpose, and a laptop in another country for a week should not
    // reschedule their reminders.
    await this.users.refreshProfile(existing.id, profile);

    return { ...existing, email: profile.email };
  }

  /** A queue hiccup must not turn a sign-up into an error page. */
  private async sendWelcome(user: User): Promise<void> {
    const email = welcomeEmail({
      name: user.displayName?.trim() || 'kamu',
      dashboardUrl: new URL('/pengaturan', this.session.webAppUrl).toString(),
    });

    try {
      await this.mail.enqueue(
        mailMessage(user.email, email, 'welcome'),
        `welcome:${user.id}`,
      );
    } catch (error) {
      this.logger.error(
        `Welcome email for user ${user.id} was not queued`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  /**
   * `Intl.DateTimeFormat().resolvedOptions().timeZone` from the browser. An
   * unknown or missing value falls back rather than failing the sign-in — a
   * wrong reminder hour is fixable, a blocked sign-up is not.
   */
  private normaliseTimezone(timezone: string | undefined): string {
    if (!timezone) {
      return DEFAULT_TIMEZONE;
    }

    try {
      Intl.DateTimeFormat(undefined, { timeZone: timezone });

      return timezone;
    } catch {
      this.logger.warn(`Ignoring unknown timezone from browser: ${timezone}`);

      return DEFAULT_TIMEZONE;
    }
  }
}
