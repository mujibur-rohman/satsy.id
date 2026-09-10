import {
  Controller,
  ForbiddenException,
  Get,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import {
  AttachmentPageDto,
  AttachmentUrlDto,
  toAttachmentDto,
} from './dto/attachment.dto.js';
import { QueryAttachmentsDto } from './dto/query-attachments.dto.js';
import { AttachmentsService } from './attachments.service.js';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import { canAccessStoredFiles } from '../users/plan.js';

/**
 * The "File" page of F10 §5: everything a user has sent that was not text.
 *
 * Refused files are in the list too, with the reason they were refused. That
 * is the point of keeping their rows — a capture that became nothing is
 * invisible everywhere else.
 */
@ApiTags('attachments')
@ApiCookieAuth('session')
@Controller('attachments')
export class AttachmentsController {
  constructor(private readonly attachments: AttachmentsService) {}

  @Get()
  @ApiOperation({ summary: 'List files, newest first unless told otherwise' })
  @ApiOkResponse({ type: AttachmentPageDto })
  async list(
    @CurrentUser() user: User,
    @Query() query: QueryAttachmentsDto,
  ): Promise<AttachmentPageDto> {
    if (!canAccessStoredFiles(user)) {
      throw new ForbiddenException(API_ERRORS.mediaNeedsPro);
    }

    const limit = query.limit ?? 30;
    const offset = query.offset ?? 0;
    const [rows, total] = await this.attachments.list(user.id, {
      ...query,
      limit,
      offset,
    });

    return { attachments: rows.map(toAttachmentDto), total, limit, offset };
  }

  @Get(':id/url')
  @ApiOperation({ summary: 'A short-lived link the browser can download from' })
  @ApiOkResponse({ type: AttachmentUrlDto })
  @ApiNotFoundResponse({
    description:
      'No such file, it belongs to another account, or it was never stored',
  })
  download(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AttachmentUrlDto> {
    if (!canAccessStoredFiles(user)) {
      throw new ForbiddenException(API_ERRORS.mediaNeedsPro);
    }

    return this.attachments.downloadUrl(user.id, id);
  }
}
