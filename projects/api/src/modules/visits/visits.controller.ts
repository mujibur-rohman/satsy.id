import { createHash, timingSafeEqual } from 'node:crypto';
import {
  Body,
  CanActivate,
  Controller,
  ExecutionContext,
  HttpCode,
  Injectable,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IsUUID } from 'class-validator';
import type { Request } from 'express';
import type { VisitsConfig } from '../../config/configuration.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { VisitsService } from './visits.service.js';

class RecordVisitDto {
  @IsUUID('4')
  visitorId: string;
}

@Injectable()
export class VisitIngestGuard implements CanActivate {
  private readonly key?: string;

  constructor(config: ConfigService) {
    this.key = config.getOrThrow<VisitsConfig>('visits').ingestKey;
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const supplied = request.get('x-visit-ingest-key');
    if (!this.key || !supplied) throw new UnauthorizedException();
    const digest = (value: string) =>
      createHash('sha256').update(value).digest();
    if (!timingSafeEqual(digest(supplied), digest(this.key)))
      throw new UnauthorizedException();
    return true;
  }
}

@Public()
@UseGuards(VisitIngestGuard)
@Controller('internal/visits')
export class VisitIngestController {
  constructor(private readonly visits: VisitsService) {}

  @Post()
  @HttpCode(204)
  record(@Body() body: RecordVisitDto) {
    return this.visits.record(body.visitorId);
  }
}
