import { ServiceUnavailableException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import type { GoogleConfig } from '../../config/configuration.js';
import { GoogleOAuthService } from './google-oauth.service.js';

const configWith = (google: GoogleConfig): ConfigService =>
  ({ getOrThrow: () => google }) as unknown as ConfigService;

const configured: GoogleConfig = {
  clientId: 'client-id.apps.googleusercontent.com',
  clientSecret: 'client-secret',
  callbackUrl: 'http://localhost:3100/api/v1/auth/google/callback',
};

describe('GoogleOAuthService', () => {
  /**
   * Deliberately not read from the environment: whether a developer filled in
   * their credentials must not decide what this asserts.
   */
  describe('without credentials', () => {
    const service = new GoogleOAuthService(configWith({}));

    it('reports itself unconfigured', () => {
      expect(service.isConfigured).toBe(false);
    });

    it('refuses to build a consent URL rather than producing a broken one', () => {
      expect(() => service.consentUrl('state')).toThrow(
        ServiceUnavailableException,
      );
    });
  });

  describe('with credentials', () => {
    const service = new GoogleOAuthService(configWith(configured));

    it('sends the browser to Google with the state attached', () => {
      const url = new URL(service.consentUrl('signed-state'));

      expect(url.origin).toBe('https://accounts.google.com');
      expect(url.searchParams.get('client_id')).toBe(configured.clientId);
      expect(url.searchParams.get('redirect_uri')).toBe(configured.callbackUrl);
      expect(url.searchParams.get('state')).toBe('signed-state');
      expect(url.searchParams.get('response_type')).toBe('code');
    });

    it('asks for identity only, and no Google data', () => {
      const scope =
        new URL(service.consentUrl('s')).searchParams.get('scope') ?? '';

      expect(scope.split(' ').sort()).toEqual(['email', 'openid', 'profile']);
    });
  });
});
