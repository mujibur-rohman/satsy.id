import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { CookieOptions, Response } from 'express';
import type { AppConfig, SessionConfig } from '../../config/configuration.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { SupportedLocale } from '../../common/types/locale.type.js';

export const SESSION_COOKIE = 'satsy_session';

const SESSION_TOKEN_TYPE = 'session';
const STATE_TOKEN_TYPE = 'oauth_state';
const CALENDAR_STATE_TOKEN_TYPE = 'calendar_oauth_state';
const STATE_TTL = '10m';

interface SessionClaims {
  typ: typeof SESSION_TOKEN_TYPE;
  sub: string;
}

interface StateClaims {
  typ: typeof STATE_TOKEN_TYPE;
  timezone: string;
  locale: SupportedLocale;
}

interface CalendarStateClaims {
  typ: typeof CALENDAR_STATE_TOKEN_TYPE;
  sub: string;
  access: 'read' | 'write';
}

/**
 * Sessions are a signed cookie with no server-side row (F10 §8). Everything
 * that signs or verifies one lives here.
 *
 * Both the session and the OAuth `state` are signed with the same secret, so
 * each carries a `typ` claim that is checked on the way back in. Without it a
 * 10-minute state token would be accepted as a 30-day session.
 *
 * The cost of no session table: a session cannot be revoked before it expires.
 * Signing out clears the browser's copy, but a stolen cookie stays valid for
 * its full term, and rotating `SESSION_SECRET` is the only way to end every
 * session at once. That is the trade F10 accepts for having no login codes and
 * no session storage.
 */
@Injectable()
export class SessionService {
  private readonly session: SessionConfig;
  private readonly app: AppConfig;

  constructor(
    private readonly jwt: JwtService,
    config: ConfigService,
  ) {
    this.session = config.getOrThrow<SessionConfig>('session');
    this.app = config.getOrThrow<AppConfig>('app');
  }

  issue(response: Response, userId: string): void {
    response.cookie(
      SESSION_COOKIE,
      this.mintToken(userId),
      this.cookieOptions(),
    );
  }

  /** The token on its own, without a response to attach it to. */
  mintToken(userId: string): string {
    return this.jwt.sign(
      { typ: SESSION_TOKEN_TYPE, sub: userId } satisfies SessionClaims,
      {
        expiresIn: `${this.session.ttlDays}d`,
      },
    );
  }

  clear(response: Response): void {
    response.clearCookie(SESSION_COOKIE, this.cookieOptions());
  }

  /** Returns the user id, or throws — a malformed cookie is not a partial success. */
  readUserId(token: string): string {
    let claims: SessionClaims;

    try {
      claims = this.jwt.verify<SessionClaims>(token);
    } catch {
      throw new UnauthorizedException(API_ERRORS.sessionInvalid);
    }

    if (claims.typ !== SESSION_TOKEN_TYPE || !claims.sub) {
      throw new UnauthorizedException(API_ERRORS.sessionInvalid);
    }

    return claims.sub;
  }

  /**
   * The OAuth `state`, signed so the callback can trust it. It doubles as the
   * carrier for the browser timezone from F01 §4.1 — the value is only
   * available in the tab that started the flow, and it has to survive a round
   * trip through Google.
   */
  issueState(timezone: string, locale: SupportedLocale = 'id-ID'): string {
    return this.jwt.sign(
      { typ: STATE_TOKEN_TYPE, timezone, locale } satisfies StateClaims,
      {
        expiresIn: STATE_TTL,
      },
    );
  }

  readState(state: string): StateClaims {
    let claims: StateClaims;

    try {
      claims = this.jwt.verify<StateClaims>(state);
    } catch {
      throw new UnauthorizedException(API_ERRORS.signInAttemptExpired);
    }

    if (claims.typ !== STATE_TOKEN_TYPE) {
      throw new UnauthorizedException(API_ERRORS.signInAttemptExpired);
    }

    return claims;
  }

  issueCalendarState(
    userId: string,
    access: 'read' | 'write' = 'read',
  ): string {
    return this.jwt.sign(
      {
        typ: CALENDAR_STATE_TOKEN_TYPE,
        sub: userId,
        access,
      } satisfies CalendarStateClaims,
      { expiresIn: STATE_TTL },
    );
  }

  readCalendarState(state: string): CalendarStateClaims {
    let claims: CalendarStateClaims;

    try {
      claims = this.jwt.verify<CalendarStateClaims>(state);
    } catch {
      throw new UnauthorizedException(API_ERRORS.signInAttemptExpired);
    }

    if (
      claims.typ !== CALENDAR_STATE_TOKEN_TYPE ||
      !claims.sub ||
      !['read', 'write'].includes(claims.access)
    ) {
      throw new UnauthorizedException(API_ERRORS.signInAttemptExpired);
    }

    return claims;
  }

  private cookieOptions(): CookieOptions {
    return {
      httpOnly: true,
      secure: this.app.isProduction,
      // `lax` and not `strict`: the cookie is set on a redirect coming back
      // from Google, and `strict` would drop it on exactly that navigation.
      sameSite: 'lax',
      path: '/',
      domain: this.session.cookieDomain || undefined,
      maxAge: this.session.ttlDays * 24 * 60 * 60 * 1000,
    };
  }
}
