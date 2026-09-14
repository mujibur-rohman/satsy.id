import {
  ForbiddenException,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  createHash,
  randomBytes,
  randomUUID,
  timingSafeEqual,
} from 'node:crypto';
import type { User } from '../../database/entities/index.js';
import type {
  GoogleConfig,
  SessionConfig,
} from '../../config/configuration.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import { SessionService } from '../auth/session.service.js';
import { mailMessage } from '../mail/mail-job.js';
import { MailQueue } from '../mail/mail-queue.service.js';
import { calendarDisconnectedEmail } from '../mail/templates/satsy-emails.js';
import { planLimits } from '../users/plan.js';
import { UsersRepository } from '../users/users.repository.js';
import { CalendarConnectionsRepository } from './calendar-connections.repository.js';
import type { CalendarConnectionDto } from './dto/calendar-connection.dto.js';
import { GoogleCalendarOAuthService } from './google-calendar-oauth.service.js';
import { CalendarTokenService } from './calendar-token.service.js';
import { CalendarSyncRepository } from './calendar-sync.repository.js';
import {
  GOOGLE_CALENDAR_WRITE_SCOPE,
  type GoogleCalendarEvent,
} from './google-calendar-oauth.service.js';
import { CalendarQueue } from './calendar-queue.service.js';
import { CalendarOutboundService } from './calendar-outbound.service.js';

@Injectable()
export class CalendarService {
  private readonly logger = new Logger(CalendarService.name);
  private readonly session: SessionConfig;
  private readonly googleConfig: GoogleConfig;

  constructor(
    private readonly connections: CalendarConnectionsRepository,
    private readonly google: GoogleCalendarOAuthService,
    private readonly tokens: CalendarTokenService,
    private readonly sessions: SessionService,
    private readonly users: UsersRepository,
    private readonly syncRepository: CalendarSyncRepository,
    private readonly outbound: CalendarOutboundService,
    private readonly queue: CalendarQueue,
    private readonly mail: MailQueue,
    config: ConfigService,
  ) {
    this.session = config.getOrThrow<SessionConfig>('session');
    this.googleConfig = config.getOrThrow<GoogleConfig>('google');
  }

  async status(user: User): Promise<CalendarConnectionDto> {
    const connection = await this.connections.findOne(user.id, {
      provider: 'google',
    });
    return {
      available: this.google.isConfigured && this.tokens.isConfigured,
      entitled: planLimits(user).calendarSync,
      connected: connection?.status === 'active',
      writeEnabled:
        connection?.grantedScopes.includes(GOOGLE_CALENDAR_WRITE_SCOPE) ??
        false,
      accountEmail: connection?.providerAccountEmail ?? null,
      status: connection?.status ?? null,
      lastSyncedAt: connection?.lastSyncedAt?.toISOString() ?? null,
    };
  }

  connectUrl(user: User, write = false): string {
    if (!planLimits(user).calendarSync) {
      throw new ForbiddenException(API_ERRORS.calendarSyncNeedsPro);
    }
    if (!this.google.isConfigured || !this.tokens.isConfigured) {
      throw new ServiceUnavailableException(API_ERRORS.googleNotConfigured);
    }
    return this.google.consentUrl(
      this.sessions.issueCalendarState(user.id, write ? 'write' : 'read'),
      user.email,
      write,
    );
  }

  async complete(code: string, state: string): Promise<void> {
    const { sub: userId, access } = this.sessions.readCalendarState(state);
    const user = await this.users.findById(userId);
    if (!user || !planLimits(user).calendarSync) {
      throw new UnauthorizedException(API_ERRORS.signInRequired);
    }

    const grant = await this.google.exchange(
      code,
      access === 'write' ? GOOGLE_CALENDAR_WRITE_SCOPE : undefined,
    );
    if (grant.googleSub !== user.googleSub) {
      throw new UnauthorizedException(API_ERRORS.googleSignInFailed);
    }

    const existing = await this.connections.findOne(user.id, {
      provider: 'google',
    });
    const encryptedRefreshToken = grant.refreshToken
      ? this.tokens.encrypt(grant.refreshToken)
      : existing?.encryptedRefreshToken;
    if (!encryptedRefreshToken) {
      throw new UnauthorizedException(API_ERRORS.googleSignInFailed);
    }

    if (existing) {
      await this.connections.update(
        user.id,
        { id: existing.id },
        {
          providerAccountId: grant.googleSub,
          providerAccountEmail: grant.email,
          encryptedRefreshToken,
          grantedScopes: grant.scopes,
          status: 'active',
          lastErrorCode: null,
        },
      );
    } else {
      await this.connections.create(user.id, {
        provider: 'google',
        providerAccountId: grant.googleSub,
        providerAccountEmail: grant.email,
        calendarId: 'primary',
        encryptedRefreshToken,
        grantedScopes: grant.scopes,
        status: 'active',
        lastSyncedAt: null,
        lastErrorCode: null,
      });
    }

    try {
      await this.sync(user);
      await this.ensureWatch(user.id);
    } catch (error) {
      // The grant is still valid even when Google's event endpoint is
      // temporarily unavailable. Manual sync can retry from Settings.
      this.logger.warn(`Initial Calendar sync failed: ${String(error)}`);
    }
  }

  async disconnect(userId: string): Promise<void> {
    const connection = await this.connections.findOne(userId, {
      provider: 'google',
    });
    if (!connection) return;

    try {
      const refreshToken = this.tokens.decrypt(
        connection.encryptedRefreshToken,
      );
      if (connection.watchChannelId && connection.watchResourceId) {
        await this.google.stopWatch(
          refreshToken,
          connection.watchChannelId,
          connection.watchResourceId,
        );
      }
      await this.google.revoke(refreshToken);
    } catch (error) {
      this.logger.warn(`Could not revoke Calendar grant: ${String(error)}`);
    }

    await this.connections.update(
      userId,
      { id: connection.id },
      {
        status: 'disconnected',
        encryptedRefreshToken: '',
        watchChannelId: null,
        watchResourceId: null,
        watchTokenHash: null,
        watchExpiresAt: null,
      },
    );
  }

  async sync(user: User): Promise<{
    created: number;
    updated: number;
    removed: number;
  }> {
    if (!planLimits(user).calendarSync) {
      throw new ForbiddenException(API_ERRORS.calendarSyncNeedsPro);
    }
    const connection = await this.connections.findOne(user.id, {
      provider: 'google',
      status: 'active',
    });
    if (!connection || !connection.encryptedRefreshToken) {
      throw new UnauthorizedException(API_ERRORS.googleSignInFailed);
    }

    const refreshToken = this.tokens.decrypt(connection.encryptedRefreshToken);
    const now = new Date();
    let firstPush: { created: number; updated: number; removed: number };
    try {
      firstPush = await this.outbound.push(user, connection);
    } catch (error) {
      await this.markAuthorizationFailure(user.id, connection.id, error);
      throw error;
    }
    let pulled: { events: GoogleCalendarEvent[]; nextSyncToken?: string };
    try {
      pulled = await this.pull(connection, refreshToken, now);
    } catch (error) {
      if (googleStatus(error) === 410 && connection.syncToken) {
        await this.connections.update(
          user.id,
          { id: connection.id },
          { syncToken: null },
        );
        connection.syncToken = null;
        pulled = await this.pull(connection, refreshToken, now);
      } else {
        await this.markAuthorizationFailure(user.id, connection.id, error);
        throw error;
      }
    }

    const pulledCounts = await this.syncRepository.applyGoogleEvents(
      user,
      connection,
      pulled.events,
    );
    let secondPush: { created: number; updated: number; removed: number };
    try {
      secondPush = await this.outbound.push(user, connection);
    } catch (error) {
      await this.markAuthorizationFailure(user.id, connection.id, error);
      throw error;
    }
    await this.connections.update(
      user.id,
      { id: connection.id },
      {
        syncToken: pulled.nextSyncToken ?? connection.syncToken,
        lastSyncedAt: new Date(),
        lastErrorCode: null,
      },
    );
    return {
      created: firstPush.created + pulledCounts.created + secondPush.created,
      updated: firstPush.updated + pulledCounts.updated + secondPush.updated,
      removed: firstPush.removed + pulledCounts.removed + secondPush.removed,
    };
  }

  async syncByUserId(userId: string): Promise<void> {
    const user = await this.users.findById(userId);
    if (!user || !planLimits(user).calendarSync) return;
    await this.sync(user);
  }

  async ensureWatch(userId: string): Promise<boolean> {
    const address = this.googleConfig.calendarWebhookUrl;
    if (!address) return false;
    const user = await this.users.findById(userId);
    if (!user || !planLimits(user).calendarSync) return false;
    const connection = await this.connections.findOne(userId, {
      provider: 'google',
      status: 'active',
    });
    if (!connection?.encryptedRefreshToken) return false;

    const refreshToken = this.tokens.decrypt(connection.encryptedRefreshToken);
    const channelId = randomUUID();
    const channelToken = randomBytes(32).toString('base64url');
    const watched = await this.google.watchEvents(
      refreshToken,
      connection.calendarId,
      { id: channelId, address, token: channelToken },
    );
    const expiresAt = watched.expiration
      ? new Date(Number(watched.expiration))
      : new Date(Date.now() + 7 * 86_400_000);

    const oldChannelId = connection.watchChannelId;
    const oldResourceId = connection.watchResourceId;
    await this.connections.update(
      userId,
      { id: connection.id },
      {
        watchChannelId: watched.id,
        watchResourceId: watched.resourceId,
        watchTokenHash: hashWatchToken(channelToken),
        watchExpiresAt: expiresAt,
      },
    );
    await this.queue.scheduleRenewal(userId, expiresAt);

    if (oldChannelId && oldResourceId && oldChannelId !== watched.id) {
      try {
        await this.google.stopWatch(refreshToken, oldChannelId, oldResourceId);
      } catch (error) {
        this.logger.warn(`Could not stop old Calendar watch: ${String(error)}`);
      }
    }
    return true;
  }

  async receiveNotification(
    channelId: string | undefined,
    resourceId: string | undefined,
    channelToken: string | undefined,
  ): Promise<boolean> {
    if (!channelId || !resourceId || !channelToken) return false;
    const connection = await this.connections.findByWatchChannel(channelId);
    if (
      !connection ||
      connection.watchResourceId !== resourceId ||
      !connection.watchTokenHash ||
      !safeEqual(connection.watchTokenHash, hashWatchToken(channelToken))
    ) {
      return false;
    }
    void this.queue.enqueueSync(connection.userId);
    return true;
  }

  private async pull(
    connection: { calendarId: string; syncToken: string | null },
    refreshToken: string,
    now: Date,
  ): Promise<{ events: GoogleCalendarEvent[]; nextSyncToken?: string }> {
    const events: GoogleCalendarEvent[] = [];
    let pageToken: string | undefined;
    let nextSyncToken: string | undefined;
    do {
      const page = await this.google.events(
        refreshToken,
        connection.calendarId,
        {
          ...(connection.syncToken
            ? { syncToken: connection.syncToken }
            : {
                timeMin: new Date(now.getTime() - 7 * 86_400_000).toISOString(),
                timeMax: new Date(
                  now.getTime() + 365 * 86_400_000,
                ).toISOString(),
              }),
          pageToken,
        },
      );
      events.push(...(page.items ?? []));
      pageToken = page.nextPageToken;
      nextSyncToken = page.nextSyncToken ?? nextSyncToken;
    } while (pageToken);

    return { events, nextSyncToken };
  }

  private async markAuthorizationFailure(
    userId: string,
    connectionId: string,
    error: unknown,
  ): Promise<void> {
    if (
      googleStatus(error) !== 401 &&
      !String(error).toLowerCase().includes('invalid_grant')
    ) {
      return;
    }
    // Only the transition away from `active` is news. A connection that is
    // already waiting for the user must not mail them on every failed sync.
    const connection = await this.connections.findOne(userId, {
      id: connectionId,
    });
    if (!connection || connection.status === 'needs_reauth') return;
    await this.connections.update(
      userId,
      { id: connectionId },
      { status: 'needs_reauth', lastErrorCode: 'authorization_failed' },
    );
    await this.sendReauthEmail(userId, connection.id, connection.updatedAt);
  }

  private async sendReauthEmail(
    userId: string,
    connectionId: string,
    lastChangedAt: Date,
  ): Promise<void> {
    try {
      const user = await this.users.findById(userId);
      if (!user) return;
      const email = calendarDisconnectedEmail({
        name: user.displayName?.trim() || 'kamu',
        timeZone: user.timezone,
        reconnectUrl: new URL('/pengaturan', this.session.webAppUrl).toString(),
      });
      await this.mail.enqueueOnce(
        mailMessage(user.email, email, 'calendar-needs-reauth'),
        `calendar-needs-reauth:${connectionId}:${lastChangedAt.getTime()}`,
      );
    } catch (error) {
      this.logger.error(
        `Calendar reauth email for user ${userId} was not queued`,
        error instanceof Error ? error.stack : String(error),
      );
    }
  }

  resultUrl(result: 'connected' | 'error'): string {
    const url = new URL('/pengaturan', this.session.webAppUrl);
    url.searchParams.set('calendar', result);
    return url.toString();
  }
}

function googleStatus(error: unknown): number | undefined {
  if (!error || typeof error !== 'object' || !('response' in error)) {
    return undefined;
  }
  const response = error.response;
  if (!response || typeof response !== 'object' || !('status' in response)) {
    return undefined;
  }
  return typeof response.status === 'number' ? response.status : undefined;
}

function hashWatchToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
