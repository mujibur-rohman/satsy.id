import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { translateApiMessage } from '../copy/api-errors.copy.js';

export interface ErrorEnvelope {
  statusCode: number;
  error: string;
  message: string | string[];
  path: string;
  requestId?: string;
  timestamp: string;
}

/**
 * One error shape for the whole API. Unexpected errors are logged in full,
 * but what reaches the client stays generic.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const envelope = this.toEnvelope(exception, request);

    if (envelope.statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      this.logger.error(
        `${request.method} ${request.url} -> ${envelope.statusCode}`,
        exception instanceof Error ? exception.stack : String(exception),
      );
    }

    response.status(envelope.statusCode).json(envelope);
  }

  private toEnvelope(exception: unknown, request: Request): ErrorEnvelope {
    const locale = requestLocale(request);
    const base = {
      path: request.url,
      requestId: request.headers['x-request-id'] as string | undefined,
      timestamp: new Date().toISOString(),
    };

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const payload = exception.getResponse();

      if (typeof payload === 'string') {
        return {
          ...base,
          statusCode: status,
          error: exception.name,
          message: translateApiMessage(payload, locale),
        };
      }

      const body = payload as { message?: string | string[]; error?: string };

      return {
        ...base,
        statusCode: status,
        error: body.error ?? exception.name,
        message: localizeMessage(body.message ?? exception.message, locale),
      };
    }

    return {
      ...base,
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'InternalServerError',
      message: 'An unexpected error occurred on the server',
    };
  }
}

function requestLocale(request: Request): string | undefined {
  const userLocale = (request as Request & { user?: { locale?: string } }).user
    ?.locale;
  if (userLocale) return userLocale;

  const accepted = request.headers['accept-language'];
  return typeof accepted === 'string' && accepted.toLowerCase().startsWith('en')
    ? 'en-US'
    : 'id-ID';
}

function localizeMessage(
  message: string | string[],
  locale: string | undefined,
): string | string[] {
  return Array.isArray(message)
    ? message.map((entry) => translateApiMessage(entry, locale))
    : translateApiMessage(message, locale);
}
