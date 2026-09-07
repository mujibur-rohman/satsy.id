import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Query,
  Res,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import type { Response } from 'express';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { DataPrivacyService } from './data-privacy.service.js';
import {
  DataExportQueryDto,
  DeleteAccountDto,
} from './dto/data-privacy.dto.js';

@ApiTags('users')
@ApiCookieAuth('session')
@Controller('users')
export class DataPrivacyController {
  constructor(private readonly privacy: DataPrivacyService) {}

  @Get('data-export')
  @ApiOperation({ summary: 'Download a portable copy of account data' })
  @ApiProduces('application/json', 'text/csv')
  @ApiOkResponse({ description: 'A JSON account archive or items CSV file' })
  async export(
    @CurrentUser() user: User,
    @Query() query: DataExportQueryDto,
    @Res() response: Response,
  ): Promise<void> {
    const file = await this.privacy.export(user, query.format);
    response.setHeader('content-type', file.contentType);
    response.setHeader(
      'content-disposition',
      `attachment; filename="${file.filename}"`,
    );
    response.setHeader('content-length', String(file.body.byteLength));
    response.send(file.body);
  }

  @Delete('account')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete account data after explicit confirmation' })
  @ApiNoContentResponse()
  async deleteAccount(
    @CurrentUser() user: User,
    @Body() body: DeleteAccountDto,
  ): Promise<void> {
    await this.privacy.deleteAccount(user, body.confirmation);
  }
}
