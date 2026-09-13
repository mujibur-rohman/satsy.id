import { ConfigService } from '@nestjs/config';
import { UnrecoverableError } from 'bullmq';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MailUnavailableError, ResendClient } from './resend.client.js';

const message = {
  to: 'user@example.com',
  subject: 'Halo',
  html: '<p>Halo</p>',
  text: 'Halo',
};

function client(
  mail: Record<string, unknown> = {},
  isProduction = false,
): ResendClient {
  return new ResendClient(
    new ConfigService({
      app: { isProduction },
      mail: {
        resendApiKey: 're_test',
        from: 'satsy <noreply@satsy.id>',
        ...mail,
      },
    }),
  );
}

function respond(status: number, body: unknown) {
  const fetcher = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(body), { status }),
  );
  vi.stubGlobal('fetch', fetcher);
  return fetcher;
}

describe('ResendClient', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sends from the configured address with the idempotency key', async () => {
    const fetcher = respond(200, { id: 'email-1' });

    await expect(client().send(message, 'welcome:u1')).resolves.toBe('email-1');

    const [, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe(
      'welcome:u1',
    );
    expect(JSON.parse(init.body as string)).toMatchObject({
      from: 'satsy <noreply@satsy.id>',
      to: 'user@example.com',
      subject: 'Halo',
    });
  });

  it('does not retry a request Resend rejected as wrong', async () => {
    respond(403, { name: 'validation_error', message: 'domain is not verified' });

    await expect(client().send(message, 'k')).rejects.toBeInstanceOf(
      UnrecoverableError,
    );
  });

  it.each([429, 500])('leaves a %i retryable', async (status) => {
    respond(status, { name: 'rate_limit_exceeded', message: 'slow down' });

    await expect(client().send(message, 'k')).rejects.toBeInstanceOf(
      MailUnavailableError,
    );
  });

  it('only logs in development when no key is configured', async () => {
    const fetcher = respond(200, { id: 'never' });

    await expect(
      client({ resendApiKey: undefined }).send(message, 'k'),
    ).resolves.toBeNull();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('fails the job in production when no key is configured', async () => {
    respond(200, { id: 'never' });

    await expect(
      client({ resendApiKey: undefined }, true).send(message, 'k'),
    ).rejects.toThrow('RESEND_API_KEY');
  });
});
