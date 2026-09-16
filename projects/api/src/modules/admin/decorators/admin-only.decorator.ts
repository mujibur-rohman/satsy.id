import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiExcludeController, ApiSecurity } from '@nestjs/swagger';
import { Public } from '../../auth/decorators/public.decorator.js';
import { AdminApiKeyGuard } from '../guards/admin-api-key.guard.js';

/**
 * The only way an admin controller is allowed to be declared.
 *
 * `SessionGuard` is global, so an admin route needs `@Public()` to get past it
 * *and* `AdminApiKeyGuard` to be protected at all. Two decorators means one
 * can be forgotten, and forgetting the second one publishes every user's
 * metadata. Binding them together removes the choice; `admin-routes-guarded.spec.ts`
 * fails the build if a controller under `/admin` was declared any other way.
 *
 * Kept out of the public Swagger document: the admin surface is not part of
 * the API anyone outside this repository is meant to call.
 */
export function AdminOnly(): ClassDecorator & MethodDecorator {
  return applyDecorators(
    Public(),
    UseGuards(AdminApiKeyGuard),
    ApiSecurity('admin-key'),
    ApiExcludeController(),
  );
}
