import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../authenticated-request.js';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator.js';
import { SESSION_COOKIE, SessionService } from '../session.service.js';
import { UsersRepository } from '../../users/users.repository.js';
import { API_ERRORS } from '../../../common/copy/api-errors.copy.js';

/**
 * Registered globally, so every route is private unless it says `@Public()`.
 *
 * The account is loaded from the database on each request rather than trusted
 * from the cookie. It costs one indexed lookup, and it buys the guarantee that
 * a deleted account, an expired plan or a changed timezone takes effect on the
 * next request instead of in thirty days.
 */
@Injectable()
export class SessionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
    private readonly users: UsersRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = request.cookies?.[SESSION_COOKIE] as string | undefined;

    if (!token) {
      throw new UnauthorizedException(API_ERRORS.signInRequired);
    }

    const user = await this.users.findById(this.sessions.readUserId(token));

    if (!user || user.accountKind === 'group') {
      // Valid signature, account gone. Same answer as no cookie at all.
      throw new UnauthorizedException(API_ERRORS.signInRequired);
    }

    request.user = user;

    return true;
  }
}
