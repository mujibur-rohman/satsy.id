import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Injectable,
  UnauthorizedException,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Request } from 'express';
import type { AdminConfig } from '../../../config/configuration.js';

export const ADMIN_KEY_HEADER = 'x-admin-key';

export interface AdminRequest extends Request {
  /** `admin:<kid>` — who to blame in `audit_log`. */
  adminActor: string;
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

/** Identifies which key a session came from, so a rotation stays readable in the audit. */
export function adminKid(key: string): string {
  return sha256(key).toString('hex').slice(0, 8);
}

/**
 * Admin app §3.3.
 *
 * Both sides are hashed before the comparison so the buffers are always the
 * same length: `timingSafeEqual` throws on a length mismatch, and that throw
 * is itself a side channel that leaks the length of the real key.
 *
 * Fails closed. No key configured means every request is refused, not that
 * the check is skipped — the opposite default is how an empty env var turns
 * into an open admin API.
 */
@Injectable()
export class AdminApiKeyGuard implements CanActivate {
  private readonly config: AdminConfig;

  constructor(config: ConfigService) {
    this.config = config.getOrThrow<AdminConfig>('admin');
  }

  canActivate(context: ExecutionContext): boolean {
    const accepted = [this.config.apiKey, this.config.previousApiKey].filter(
      (key): key is string => typeof key === 'string' && key.length >= 32,
    );

    if (accepted.length === 0) {
      throw new UnauthorizedException('Admin API is not configured');
    }

    const request = context.switchToHttp().getRequest<AdminRequest>();
    const presented = request.headers[ADMIN_KEY_HEADER];

    if (typeof presented !== 'string' || presented.length === 0) {
      throw new UnauthorizedException('Admin key required');
    }

    const digest = sha256(presented);
    const matched = accepted.find((key) =>
      timingSafeEqual(digest, sha256(key)),
    );

    if (!matched) {
      throw new UnauthorizedException('Admin key rejected');
    }

    request.adminActor = `admin:${adminKid(matched)}`;

    return true;
  }
}
