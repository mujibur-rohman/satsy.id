import {
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiFoundResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import { CalendarService } from './calendar.service.js';
import { CalendarConnectionDto } from './dto/calendar-connection.dto.js';

@ApiTags('calendar')
@Controller('calendar')
export class CalendarController {
  constructor(private readonly calendar: CalendarService) {}

  @Get('connection')
  @ApiCookieAuth('session')
  @ApiOkResponse({ type: CalendarConnectionDto })
  status(@CurrentUser() user: User): Promise<CalendarConnectionDto> {
    return this.calendar.status(user);
  }

  @Post('sync')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth('session')
  @ApiOperation({ summary: 'Pull Google Calendar changes now' })
  sync(@CurrentUser() user: User) {
    return this.calendar.sync(user);
  }

  @Public()
  @Post('google/webhook')
  @HttpCode(HttpStatus.NO_CONTENT)
  async webhook(
    @Headers('x-goog-channel-id') channelId: string | undefined,
    @Headers('x-goog-resource-id') resourceId: string | undefined,
    @Headers('x-goog-channel-token') channelToken: string | undefined,
  ): Promise<void> {
    await this.calendar.receiveNotification(
      channelId,
      resourceId,
      channelToken,
    );
  }

  @Get('google/connect')
  @ApiCookieAuth('session')
  @ApiOperation({ summary: 'Start the separate Google Calendar consent flow' })
  @ApiFoundResponse({ description: 'Redirect to Google consent' })
  connect(
    @CurrentUser() user: User,
    @Query('access') access: string | undefined,
    @Res() response: Response,
  ): void {
    response.redirect(this.calendar.connectUrl(user, access === 'write'));
  }

  @Public()
  @Get('google/callback')
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() response: Response,
  ): Promise<void> {
    if (error || !code || !state) {
      response.redirect(this.calendar.resultUrl('error'));
      return;
    }

    try {
      await this.calendar.complete(code, state);
      response.redirect(this.calendar.resultUrl('connected'));
    } catch {
      response.redirect(this.calendar.resultUrl('error'));
    }
  }

  @Delete('connection')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiCookieAuth('session')
  @ApiNoContentResponse()
  disconnect(@CurrentUser() user: User): Promise<void> {
    return this.calendar.disconnect(user.id);
  }
}
