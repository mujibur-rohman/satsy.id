import { createHash, timingSafeEqual } from 'node:crypto';
import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AdminConfig } from '../../../config/configuration.js';
import { adminKid } from '../guards/admin-api-key.guard.js';
import { AdminAuditService } from './admin-audit.service.js';

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60_000;

interface Attempts {
  count: number;
  firstAt: number;
}

/**
 * Admin app §3.2.
 *
 * The rate limit lives in memory because there is one admin process. That is
 * a deliberate limit, not an oversight: the moment a second instance exists,
 * this has to move to Redis or the effective limit doubles.
 */
@Injectable()
export class AdminAuthService {
  private readonly admin: AdminConfig;
  private readonly attempts = new Map<string, Attempts>();

  constructor(
    config: ConfigService,
    private readonly audit: AdminAuditService,
  ) {
    this.admin = config.getOrThrow<AdminConfig>('admin');
  }

  /**
   * Both outcomes are recorded. A failed admin login is the first thing
   * visible in a credential-stuffing attempt, and §4.15 alerts on five of
   * them in fifteen minutes — which is only possible if they are written down.
   */
  async login(key: string, ip: string, userAgent?: string) {
    if (this.blocked(ip)) {
      throw new UnauthorizedException(
        'Terlalu banyak percobaan. Coba lagi dalam 15 menit.',
      );
    }

    const accepted = [this.admin.apiKey, this.admin.previousApiKey].filter(
      (value): value is string =>
        typeof value === 'string' && value.length >= 32,
    );

    const digest = sha256(key);
    const matched = accepted.find((candidate) =>
      timingSafeEqual(digest, sha256(candidate)),
    );

    if (!matched) {
      this.fail(ip);
      await this.audit
        .record({
          actor: 'admin:unknown',
          action: 'admin_login_failed',
          metadata: { userAgent: userAgent ?? null },
          ipAddress: ip,
        })
        // A failed login must return 401 even if it could not be written
        // down; the alternative is a 503 that tells an attacker the audit
        // table is the way in.
        .catch(() => undefined);

      throw new UnauthorizedException('Kunci tidak dikenal');
    }

    this.attempts.delete(ip);

    const actor = `admin:${adminKid(matched)}`;

    await this.audit.record({
      actor,
      action: 'admin_login',
      metadata: {
        userAgent: userAgent ?? null,
        rotated: matched !== this.admin.apiKey,
      },
      ipAddress: ip,
    });

    return {
      actor,
      // Told to the operator so a key that is about to be retired is visible
      // on the screen rather than only in the deploy notes.
      usingPreviousKey: matched !== this.admin.apiKey,
    };
  }

  private blocked(ip: string): boolean {
    const record = this.attempts.get(ip);

    if (!record) return false;
    if (Date.now() - record.firstAt > WINDOW_MS) {
      this.attempts.delete(ip);

      return false;
    }

    return record.count >= MAX_ATTEMPTS;
  }

  private fail(ip: string): void {
    const record = this.attempts.get(ip);

    if (!record || Date.now() - record.firstAt > WINDOW_MS) {
      this.attempts.set(ip, { count: 1, firstAt: Date.now() });

      return;
    }

    record.count += 1;
  }
}

function sha256(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}
