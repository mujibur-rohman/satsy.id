import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AdminRequest } from '../guards/admin-api-key.guard.js';

/**
 * `admin:<kid>` of the key that opened this request.
 *
 * Derived from the key by the guard, never read from a header: a header the
 * caller controls is a signature the caller can forge, and this value is what
 * the audit log names as the actor.
 */
export const AdminActor = createParamDecorator(
  (_data: unknown, context: ExecutionContext): string =>
    context.switchToHttp().getRequest<AdminRequest>().adminActor,
);
