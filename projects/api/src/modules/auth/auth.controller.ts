import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiExcludeEndpoint,
  ApiFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { User } from '../../database/entities/index.js';
import { AuthService } from './auth.service.js';
import { CurrentUser } from './decorators/current-user.decorator.js';
import { Public } from './decorators/public.decorator.js';
import { CurrentUserDto } from './dto/current-user.dto.js';
import { StartSignInDto } from './dto/start-sign-in.dto.js';
import { SessionService } from './session.service.js';

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly sessions: SessionService,
  ) {}

  @Public()
  @Get('google')
  @ApiOperation({
    summary: 'Start Google sign-in — redirects to the consent screen',
  })
  @ApiFoundResponse({ description: 'Redirect to Google' })
  startGoogle(@Query() query: StartSignInDto, @Res() response: Response): void {
    response.redirect(this.auth.startSignIn(query.timezone, query.locale));
  }

  /**
   * Google sends the browser here. Errors end as a redirect back to the web
   * app rather than a JSON body, because a person is looking at this URL — a
   * raw error envelope in the address bar is a dead end.
   */
  @Public()
  @Get('google/callback')
  @ApiExcludeEndpoint()
  async googleCallback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    if (error || !code || !state) {
      response.redirect(this.auth.failureUrl(error ?? 'missing_code'));

      return;
    }

    try {
      const user = await this.auth.completeSignIn(code, state);
      this.sessions.issue(response, user.id);
      response.redirect(this.auth.landingUrl(user));
    } catch {
      response.redirect(this.auth.failureUrl('sign_in_failed'));
    }
  }

  @Get('me')
  @ApiCookieAuth('session')
  @ApiOperation({ summary: 'The signed-in account' })
  @ApiOkResponse({ type: CurrentUserDto })
  @ApiUnauthorizedResponse({
    description: 'No session, or the session expired',
  })
  me(@CurrentUser() user: User): CurrentUserDto {
    return {
      id: user.id,
      email: user.email,
      displayName: user.displayName,
      timezone: user.timezone,
      locale: user.locale,
      plan: user.plan,
      planExpiresAt: user.planExpiresAt?.toISOString() ?? null,
      storagePurgeAt: user.storagePurgeAt?.toISOString() ?? null,
      primaryChannel: user.primaryChannel,
      onboardedAt: user.onboardedAt?.toISOString() ?? null,
    };
  }

  /**
   * Clears the browser's copy of the cookie. It cannot invalidate a cookie
   * that has already been copied elsewhere — see SessionService.
   */
  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Sign out' })
  logout(@Res({ passthrough: true }) response: Response): void {
    this.sessions.clear(response);
  }
}
