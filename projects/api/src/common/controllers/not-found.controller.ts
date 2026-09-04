import { All, Controller, NotFoundException, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../modules/auth/decorators/public.decorator.js';

/**
 * Without this, unknown routes fall through to Express' built-in handler and
 * reply with HTML — a different shape from every other error in the API. This
 * module is imported last so it only catches the leftover routes.
 *
 * `@Public()` because a typo in a URL should read as a wrong address, not as a
 * locked door — and answering 401 here would tell an anonymous caller which
 * routes exist.
 */
@Public()
@ApiExcludeController()
@Controller()
export class NotFoundController {
  @All('*splat')
  handle(@Req() request: Request): never {
    throw new NotFoundException(
      `Route ${request.method} ${request.url} not found`,
    );
  }
}
