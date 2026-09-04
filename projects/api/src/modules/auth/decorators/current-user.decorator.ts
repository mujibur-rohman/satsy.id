import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { User } from '../../../database/entities/index.js';
import type { AuthenticatedRequest } from '../authenticated-request.js';

/**
 * The signed-in account, loaded by SessionGuard. Only present on routes the
 * guard actually ran on — on a `@Public()` route it is undefined.
 */
export const CurrentUser = createParamDecorator(
  (_data: unknown, context: ExecutionContext): User | undefined =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().user,
);
