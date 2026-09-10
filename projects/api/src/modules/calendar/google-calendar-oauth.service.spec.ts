import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { GoogleConfig } from '../../config/configuration.js';
import {
  GOOGLE_CALENDAR_READ_SCOPE,
  GOOGLE_CALENDAR_WRITE_SCOPE,
  GoogleCalendarOAuthService,
} from './google-calendar-oauth.service.js';

const configWith = (google: GoogleConfig): ConfigService =>
  ({ getOrThrow: () => google }) as unknown as ConfigService;

const configured: GoogleConfig = {
  clientId: 'client-id.apps.googleusercontent.com',
  clientSecret: 'client-secret',
  calendarCallbackUrl: 'http://localhost:3100/api/v1/calendar/google/callback',
};

describe('GoogleCalendarOAuthService', () => {
  it('fails closed when the separate callback is not configured', () => {
    const service = new GoogleCalendarOAuthService(configWith({}));

    expect(service.isConfigured).toBe(false);
    expect(() => service.consentUrl('state', 'user@example.com')).toThrow(
      ServiceUnavailableException,
    );
  });

  it('requests offline, incremental, read-only Calendar access', () => {
    const service = new GoogleCalendarOAuthService(configWith(configured));
    const url = new URL(service.consentUrl('signed-state', 'user@example.com'));

    expect(url.searchParams.get('redirect_uri')).toBe(
      configured.calendarCallbackUrl,
    );
    expect(url.searchParams.get('access_type')).toBe('offline');
    expect(url.searchParams.get('include_granted_scopes')).toBe('true');
    expect(url.searchParams.get('prompt')).toBe('consent');
    expect(url.searchParams.get('login_hint')).toBe('user@example.com');
    expect((url.searchParams.get('scope') ?? '').split(' ')).toEqual(
      expect.arrayContaining(['openid', 'email', GOOGLE_CALENDAR_READ_SCOPE]),
    );
  });

  it('requests owned-event write access only after the user upgrades sync', () => {
    const service = new GoogleCalendarOAuthService(configWith(configured));
    const url = new URL(
      service.consentUrl('signed-state', 'user@example.com', true),
    );
    const scopes = (url.searchParams.get('scope') ?? '').split(' ');

    expect(scopes).toContain(GOOGLE_CALENDAR_WRITE_SCOPE);
    expect(scopes).not.toContain(GOOGLE_CALENDAR_READ_SCOPE);
  });
});
