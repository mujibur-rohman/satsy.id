import { Body, Controller, Get, Ip, Post, Req } from '@nestjs/common';
import { ApiExcludeController } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';
import type { Request } from 'express';
import { Public } from '../../auth/decorators/public.decorator.js';
import { AdminActor } from '../decorators/admin-actor.decorator.js';
import { AdminOnly } from '../decorators/admin-only.decorator.js';
import { AdminAuthService } from '../services/admin-auth.service.js';

export class AdminLoginDto {
  @IsString()
  @MinLength(32)
  key: string;
}

/**
 * Login is the one admin route that cannot sit behind `AdminApiKeyGuard` —
 * it is where the key is presented for the first time. It does the same
 * timing-safe comparison itself, plus the rate limit and the audit entries
 * that a rejected request from the guard would never produce.
 */
@Public()
@ApiExcludeController()
@Controller('admin/auth')
export class AdminAuthController {
  constructor(private readonly auth: AdminAuthService) {}

  @Post('login')
  login(
    @Body() body: AdminLoginDto,
    @Ip() ip: string,
    @Req() request: Request,
  ) {
    return this.auth.login(body.key, ip, request.headers['user-agent']);
  }
}

/** Confirms a key still works, and says which one it is. */
@AdminOnly()
@Controller('admin/session')
export class AdminSessionController {
  @Get()
  whoami(@AdminActor() actor: string) {
    return { actor, serverTime: new Date().toISOString() };
  }
}
