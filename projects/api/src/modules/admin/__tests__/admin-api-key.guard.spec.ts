import { UnauthorizedException } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { describe, expect, it } from 'vitest';
import {
  AdminApiKeyGuard,
  type AdminRequest,
} from '../guards/admin-api-key.guard.js';

const CURRENT = 'a'.repeat(40);
const PREVIOUS = 'b'.repeat(40);

function guardWith(admin: Record<string, unknown>): AdminApiKeyGuard {
  return new AdminApiKeyGuard({
    getOrThrow: () => admin,
  } as unknown as ConfigService);
}

function contextFor(key?: string) {
  const request = {
    headers: key ? { 'x-admin-key': key } : {},
  } as AdminRequest;

  return {
    request,
    context: {
      switchToHttp: () => ({ getRequest: () => request }),
    } as never,
  };
}

describe('AdminApiKeyGuard', () => {
  it('accepts the configured key and names the actor after it', () => {
    const guard = guardWith({ apiKey: CURRENT });
    const { context, request } = contextFor(CURRENT);

    expect(guard.canActivate(context)).toBe(true);
    expect(request.adminActor).toMatch(/^admin:[0-9a-f]{8}$/);
  });

  it('gives the old and the new key different actor ids', () => {
    const guard = guardWith({ apiKey: CURRENT, previousApiKey: PREVIOUS });
    const current = contextFor(CURRENT);
    const previous = contextFor(PREVIOUS);

    guard.canActivate(current.context);
    guard.canActivate(previous.context);

    // Without this, a rotation makes the audit log unable to say which key a
    // session came from — which is the whole point of recording the actor.
    expect(current.request.adminActor).not.toBe(previous.request.adminActor);
  });

  it('refuses everything when no key is configured', () => {
    const guard = guardWith({});

    expect(() => guard.canActivate(contextFor(CURRENT).context)).toThrow(
      UnauthorizedException,
    );
  });

  it('refuses a key shorter than the 32-character floor', () => {
    const guard = guardWith({ apiKey: 'short' });

    expect(() => guard.canActivate(contextFor('short').context)).toThrow(
      UnauthorizedException,
    );
  });

  it('refuses a missing header and a wrong key alike', () => {
    const guard = guardWith({ apiKey: CURRENT });

    expect(() => guard.canActivate(contextFor().context)).toThrow(
      UnauthorizedException,
    );
    expect(() => guard.canActivate(contextFor('c'.repeat(40)).context)).toThrow(
      UnauthorizedException,
    );
  });

  it('refuses a key of a different length without throwing on the comparison', () => {
    const guard = guardWith({ apiKey: CURRENT });

    // `timingSafeEqual` throws on mismatched lengths, and that throw would
    // itself leak the real key's length. Both sides are hashed first.
    expect(() => guard.canActivate(contextFor('x').context)).toThrow(
      UnauthorizedException,
    );
  });
});
