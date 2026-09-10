import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import type { GoogleConfig } from '../../config/configuration.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';

export const GOOGLE_CALENDAR_READ_SCOPE =
  'https://www.googleapis.com/auth/calendar.events.owned.readonly';
export const GOOGLE_CALENDAR_WRITE_SCOPE =
  'https://www.googleapis.com/auth/calendar.events.owned';

export interface CalendarGrant {
  googleSub: string;
  email: string;
  refreshToken: string | null;
  scopes: string[];
}

export interface GoogleCalendarEvent {
  id?: string;
  etag?: string;
  status?: string;
  summary?: string;
  description?: string;
  location?: string;
  updated?: string;
  start?: { date?: string; dateTime?: string; timeZone?: string };
  end?: { date?: string; dateTime?: string; timeZone?: string };
  recurrence?: string[];
  extendedProperties?: { private?: Record<string, string> };
}

export type GoogleCalendarEventInput = Pick<
  GoogleCalendarEvent,
  | 'id'
  | 'summary'
  | 'description'
  | 'start'
  | 'end'
  | 'recurrence'
  | 'extendedProperties'
>;

export interface GoogleEventsPage {
  items?: GoogleCalendarEvent[];
  nextPageToken?: string;
  nextSyncToken?: string;
}

export interface GoogleEventsQuery {
  pageToken?: string;
  syncToken?: string;
  timeMin?: string;
  timeMax?: string;
}

export interface GoogleWatchChannel {
  id: string;
  resourceId: string;
  expiration?: string;
}

@Injectable()
export class GoogleCalendarOAuthService {
  private readonly logger = new Logger(GoogleCalendarOAuthService.name);
  private readonly config: GoogleConfig;
  private readonly client: OAuth2Client | null;

  constructor(config: ConfigService) {
    this.config = config.getOrThrow<GoogleConfig>('google');
    const { clientId, clientSecret, calendarCallbackUrl } = this.config;
    this.client =
      clientId && clientSecret && calendarCallbackUrl
        ? new OAuth2Client({
            clientId,
            clientSecret,
            redirectUri: calendarCallbackUrl,
          })
        : null;
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  consentUrl(state: string, loginHint: string, write = false): string {
    return this.require().generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      include_granted_scopes: true,
      login_hint: loginHint,
      scope: [
        'openid',
        'email',
        write ? GOOGLE_CALENDAR_WRITE_SCOPE : GOOGLE_CALENDAR_READ_SCOPE,
      ],
      state,
    });
  }

  async exchange(
    code: string,
    fallbackScope = GOOGLE_CALENDAR_READ_SCOPE,
  ): Promise<CalendarGrant> {
    const client = this.require();
    try {
      const { tokens } = await client.getToken(code);
      if (!tokens.id_token) throw new Error('MISSING_ID_TOKEN');
      const ticket = await client.verifyIdToken({
        idToken: tokens.id_token,
        audience: this.config.clientId,
      });
      const payload = ticket.getPayload();
      if (!payload?.sub || !payload.email || !payload.email_verified) {
        throw new Error('INVALID_GOOGLE_IDENTITY');
      }

      return {
        googleSub: payload.sub,
        email: payload.email,
        refreshToken: tokens.refresh_token ?? null,
        scopes: (tokens.scope ?? fallbackScope).split(' ').filter(Boolean),
      };
    } catch (error) {
      this.logger.warn(`Calendar grant rejected by Google: ${String(error)}`);
      throw new UnauthorizedException(API_ERRORS.googleSignInFailed);
    }
  }

  async revoke(refreshToken: string): Promise<void> {
    await this.require().revokeToken(refreshToken);
  }

  async events(
    refreshToken: string,
    calendarId: string,
    query: GoogleEventsQuery,
  ): Promise<GoogleEventsPage> {
    const client = this.authorized(refreshToken);
    const response = await client.request<GoogleEventsPage>({
      url: `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
      params: {
        ...query,
        singleEvents: true,
        showDeleted: true,
        maxResults: 2500,
      },
    });
    return response.data;
  }

  async watchEvents(
    refreshToken: string,
    calendarId: string,
    channel: { id: string; address: string; token: string },
  ): Promise<GoogleWatchChannel> {
    const response = await this.authorized(
      refreshToken,
    ).request<GoogleWatchChannel>({
      method: 'POST',
      url: `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/watch`,
      data: {
        id: channel.id,
        type: 'web_hook',
        address: channel.address,
        token: channel.token,
        params: { ttl: '604800' },
      },
    });
    return response.data;
  }

  async stopWatch(
    refreshToken: string,
    channelId: string,
    resourceId: string,
  ): Promise<void> {
    await this.authorized(refreshToken).request({
      method: 'POST',
      url: 'https://www.googleapis.com/calendar/v3/channels/stop',
      data: { id: channelId, resourceId },
    });
  }

  async insertEvent(
    refreshToken: string,
    calendarId: string,
    event: GoogleCalendarEventInput,
  ): Promise<GoogleCalendarEvent> {
    const response = await this.authorized(
      refreshToken,
    ).request<GoogleCalendarEvent>({
      method: 'POST',
      url: `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events`,
      data: event,
    });
    return response.data;
  }

  async getEvent(
    refreshToken: string,
    calendarId: string,
    eventId: string,
  ): Promise<GoogleCalendarEvent> {
    const response = await this.authorized(
      refreshToken,
    ).request<GoogleCalendarEvent>({
      url: `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    });
    return response.data;
  }

  async updateEvent(
    refreshToken: string,
    calendarId: string,
    eventId: string,
    event: GoogleCalendarEventInput,
    etag?: string | null,
  ): Promise<GoogleCalendarEvent> {
    const response = await this.authorized(
      refreshToken,
    ).request<GoogleCalendarEvent>({
      method: 'PATCH',
      url: `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
      data: event,
      headers: etag ? { 'If-Match': etag } : undefined,
    });
    return response.data;
  }

  async deleteEvent(
    refreshToken: string,
    calendarId: string,
    eventId: string,
  ): Promise<void> {
    await this.authorized(refreshToken).request({
      method: 'DELETE',
      url: `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(calendarId)}/events/${encodeURIComponent(eventId)}`,
    });
  }

  private require(): OAuth2Client {
    if (!this.client) {
      throw new ServiceUnavailableException(API_ERRORS.googleNotConfigured);
    }
    return this.client;
  }

  private authorized(refreshToken: string): OAuth2Client {
    const { clientId, clientSecret, calendarCallbackUrl } = this.config;
    if (!clientId || !clientSecret || !calendarCallbackUrl) this.require();
    const client = new OAuth2Client({
      clientId,
      clientSecret,
      redirectUri: calendarCallbackUrl,
    });
    client.setCredentials({ refresh_token: refreshToken });
    return client;
  }
}
