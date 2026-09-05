import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import type { GoogleConfig } from '../../config/configuration.js';
import type { GoogleProfile } from '../users/users.repository.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';

/**
 * The only part of the system that talks to Google. Wraps the official client
 * so the rest of auth deals in a plain profile.
 */
@Injectable()
export class GoogleOAuthService {
  private readonly logger = new Logger(GoogleOAuthService.name);
  private readonly config: GoogleConfig;
  private readonly client: OAuth2Client | null;

  constructor(config: ConfigService) {
    this.config = config.getOrThrow<GoogleConfig>('google');

    const { clientId, clientSecret, callbackUrl } = this.config;
    this.client =
      clientId && clientSecret && callbackUrl
        ? new OAuth2Client({ clientId, clientSecret, redirectUri: callbackUrl })
        : null;

    if (!this.client) {
      this.logger.warn(
        'Google OAuth is not configured — /auth/google will answer 503 until GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and GOOGLE_CALLBACK_URL are set',
      );
    }
  }

  get isConfigured(): boolean {
    return this.client !== null;
  }

  consentUrl(state: string): string {
    return this.require().generateAuthUrl({
      access_type: 'online',
      // Identity only. satsy reads no Google data, so it asks for no scope
      // that would let it — F01 §4.1 is one button and nothing else.
      scope: ['openid', 'email', 'profile'],
      include_granted_scopes: true,
      state,
    });
  }

  /**
   * Exchanges the one-time code for an id_token and verifies it. Verification
   * is the step that matters: the code came back through the user's browser,
   * so nothing about it is trusted until Google's signature checks out.
   */
  async profileFromCode(code: string): Promise<GoogleProfile> {
    const client = this.require();

    let idToken: string | null | undefined;
    try {
      const { tokens } = await client.getToken(code);
      idToken = tokens.id_token;
    } catch (error) {
      this.logger.warn(`Code exchange rejected by Google: ${String(error)}`);
      throw new UnauthorizedException(API_ERRORS.googleSignInFailed);
    }

    if (!idToken) {
      throw new UnauthorizedException(API_ERRORS.googleSignInFailed);
    }

    const ticket = await client.verifyIdToken({
      idToken,
      audience: this.config.clientId,
    });
    const payload = ticket.getPayload();

    if (!payload?.sub || !payload.email) {
      throw new UnauthorizedException(API_ERRORS.googleSignInFailed);
    }

    // An unverified address would make `users.email` a claim rather than a
    // fact — and it is the fallback channel when WhatsApp goes down (F01 §4.8).
    if (!payload.email_verified) {
      throw new UnauthorizedException(API_ERRORS.googleEmailUnverified);
    }

    return {
      googleSub: payload.sub,
      email: payload.email,
      displayName: payload.name ?? null,
    };
  }

  private require(): OAuth2Client {
    if (!this.client) {
      throw new ServiceUnavailableException(API_ERRORS.googleNotConfigured);
    }

    return this.client;
  }
}
