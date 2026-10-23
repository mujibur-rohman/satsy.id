import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UnrecoverableError } from 'bullmq';
import type { AppConfig, MailConfig } from '../../config/configuration.js';
import type { MailMessage } from './mail-job.js';

const RESEND_EMAILS_URL = 'https://api.resend.com/emails';

interface ResendResponse {
  id?: string;
  name?: string;
  message?: string;
}

/** Worth retrying: Resend, or the road to it, is having a moment. */
export class MailUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MailUnavailableError';
  }
}

@Injectable()
export class ResendClient {
  private readonly logger = new Logger(ResendClient.name);
  private readonly config: MailConfig;
  private readonly isProduction: boolean;
  private readonly url: string;

  constructor(config: ConfigService) {
    this.config = config.getOrThrow<MailConfig>('mail');
    this.isProduction = config.getOrThrow<AppConfig>('app').isProduction;
    this.url = this.isProduction
      ? RESEND_EMAILS_URL
      : (this.config.resendApiUrl ?? RESEND_EMAILS_URL);
  }

  /**
   * Returns the Resend email id, or null when development has no key and the
   * message was only logged.
   *
   * The idempotency key goes to Resend as well as into the job id: a worker
   * that crashes after Resend accepted the email retries the job, and Resend
   * answers that retry with the first result instead of a second email. Resend
   * keeps the key for 24 hours.
   */
  async send(message: MailMessage, idempotencyKey: string): Promise<string | null> {
    const apiKey = this.config.resendApiKey;
    if (!apiKey) {
      if (this.isProduction) {
        throw new UnrecoverableError('RESEND_API_KEY is not configured');
      }
      this.logger.log(
        `RESEND_API_KEY empty, not sending "${message.subject}" to ${[message.to].flat().join(', ')}`,
      );
      return null;
    }

    let response: Response;
    try {
      response = await fetch(this.url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          from: this.config.from,
          to: message.to,
          subject: message.subject,
          html: message.html,
          text: message.text,
          reply_to: message.replyTo ?? this.config.replyTo,
          tags: message.tags,
        }),
        signal: AbortSignal.timeout(10_000),
      });
    } catch (error) {
      throw new MailUnavailableError(`Resend unreachable: ${String(error)}`);
    }

    const payload = (await response.json().catch(() => ({}))) as ResendResponse;
    if (response.ok && payload.id) return payload.id;

    const detail = `Resend ${response.status} ${payload.name ?? ''}: ${payload.message ?? 'no message'}`;
    if (
      response.status === 429 ||
      response.status >= 500 ||
      payload.name === 'concurrent_idempotent_requests'
    ) {
      throw new MailUnavailableError(detail);
    }
    // Every other 4xx is the request itself — an unverified sender domain, a
    // malformed address, a bad key. Retrying sends the same wrong request.
    throw new UnrecoverableError(detail);
  }
}
