import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCookieAuth,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { Public } from '../auth/decorators/public.decorator.js';
import {
  AttachmentDto,
  AttachmentPageDto,
  AttachmentUrlDto,
  CompleteUploadDto,
  MoveAttachmentsDto,
  MultipartPartDto,
  MultipartSessionDto,
  MultipartUploadDto,
  PresignUploadDto,
  ShareLinkDto,
  SharedFileDto,
  UpdateAttachmentDto,
  UploadAttachmentDto,
  toAttachmentDto,
} from './dto/attachment.dto.js';
import { QueryAttachmentsDto } from './dto/query-attachments.dto.js';
import {
  AttachmentsService,
  MAX_MULTIPART_UPLOAD_BYTES,
} from './attachments.service.js';

/** What multer hands over, without taking on its type package for four fields. */
interface UploadedFileLike {
  originalname: string;
  mimetype: string;
  buffer: Buffer;
  size: number;
}

/**
 * The "File" page of F10 §5, which is a file manager now: folders to file
 * things into, files that can be renamed, moved, shared and thrown away.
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
    const limit = query.limit ?? 30;
    const offset = query.offset ?? 0;
    const [rows, total] = await this.attachments.list(user.id, {
      ...query,
      limit,
      offset,
    });

    return {
      attachments: rows.map((row) =>
        toAttachmentDto(row, this.attachments.shareBaseUrl),
      ),
      total,
      limit,
      offset,
    };
  }

  @Get('trash')
  @ApiOperation({ summary: 'Files in the trash, most recently thrown first' })
  @ApiOkResponse({ type: AttachmentPageDto })
  async trash(@CurrentUser() user: User): Promise<AttachmentPageDto> {
    const rows = await this.attachments.trashed(user.id);

    return {
      attachments: rows.map((row) =>
        toAttachmentDto(row, this.attachments.shareBaseUrl),
      ),
      total: rows.length,
      limit: rows.length,
      offset: 0,
    };
  }

  /**
   * Declared above `:id` on purpose: a token is not a uuid, and route order is
   * what keeps `/attachments/shared/abc` from being parsed as an id.
   */
  @Public()
  @Get('shared/:token')
  @ApiOperation({ summary: 'What a share link reveals about the file' })
  @ApiOkResponse({ type: SharedFileDto })
  @ApiNotFoundResponse({ description: 'No such link, or it was revoked' })
  shared(@Param('token') token: string): Promise<SharedFileDto> {
    return this.attachments.sharedFile(token);
  }

  @Public()
  @Get('shared/:token/url')
  @ApiOperation({ summary: 'A short-lived download link for a shared file' })
  @ApiOkResponse({ type: AttachmentUrlDto })
  sharedUrl(@Param('token') token: string): Promise<AttachmentUrlDto> {
    return this.attachments.sharedDownloadUrl(token);
  }

  @Post('upload')
  @UseInterceptors(
    FileInterceptor('file', {
      limits: { fileSize: MAX_MULTIPART_UPLOAD_BYTES },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        folderId: { type: 'string', nullable: true },
      },
    },
  })
  @ApiOperation({
    summary: 'Legacy multipart upload (web app uses presigned PUT)',
  })
  @ApiOkResponse({ type: AttachmentDto })
  async upload(
    @CurrentUser() user: User,
    @UploadedFile() file: UploadedFileLike | undefined,
    @Body() body: UploadAttachmentDto,
  ): Promise<AttachmentDto> {
    const stored = await this.attachments.upload(
      user,
      file ?? { originalname: '', mimetype: '', buffer: Buffer.alloc(0) },
      body.folderId ?? null,
    );

    return toAttachmentDto(stored, this.attachments.shareBaseUrl);
  }

  @Post('upload/presign')
  @ApiOperation({
    summary: 'Create a 15-minute direct upload URL (maximum 50 MB)',
  })
  presignUpload(
    @CurrentUser() user: User,
    @Body() body: PresignUploadDto,
  ): Promise<{ url: string; token: string; headers: Record<string, string> }> {
    return this.attachments.presignUpload(user, {
      filename: body.filename,
      mimeType: body.mimeType,
      sizeBytes: body.sizeBytes,
      folderId: body.folderId ?? null,
    });
  }

  @Post('upload/complete')
  @ApiOperation({ summary: 'Verify and register a direct upload' })
  @ApiOkResponse({ type: AttachmentDto })
  async completeUpload(
    @CurrentUser() user: User,
    @Body() body: CompleteUploadDto,
  ): Promise<AttachmentDto> {
    const stored = await this.attachments.completeUpload(user, body.token);
    return toAttachmentDto(stored, this.attachments.shareBaseUrl);
  }

  @Post('upload/multipart/start')
  @ApiOperation({ summary: 'Start a resumable direct upload' })
  startMultipartUpload(
    @CurrentUser() user: User,
    @Body() body: MultipartUploadDto,
  ) {
    return this.attachments.startMultipartUpload(user, {
      filename: body.filename,
      mimeType: body.mimeType,
      sizeBytes: body.sizeBytes,
      folderId: body.folderId ?? null,
    });
  }

  @Post('upload/multipart/part')
  @ApiOperation({ summary: 'Sign a multipart upload part' })
  signMultipartPart(@CurrentUser() user: User, @Body() body: MultipartPartDto) {
    return this.attachments.signMultipartPart(
      user,
      body.token,
      body.uploadId,
      body.partNumber,
    );
  }

  @Post('upload/multipart/complete')
  @ApiOperation({ summary: 'Complete and register a multipart upload' })
  async finishMultipartUpload(
    @CurrentUser() user: User,
    @Body() body: MultipartSessionDto,
  ): Promise<AttachmentDto> {
    const stored = await this.attachments.finishMultipartUpload(
      user,
      body.token,
      body.uploadId,
    );
    return toAttachmentDto(stored, this.attachments.shareBaseUrl);
  }

  @Post('upload/multipart/cancel')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Cancel a multipart upload' })
  cancelMultipartUpload(
    @CurrentUser() user: User,
    @Body() body: MultipartSessionDto,
  ): Promise<void> {
    return this.attachments.cancelMultipartUpload(
      user,
      body.token,
      body.uploadId,
    );
  }

  @Post('move')
  @ApiOperation({ summary: 'Move a selection of files into one folder' })
  @ApiOkResponse({ schema: { properties: { moved: { type: 'number' } } } })
  async move(
    @CurrentUser() user: User,
    @Body() body: MoveAttachmentsDto,
  ): Promise<{ moved: number }> {
    return {
      moved: await this.attachments.move(
        user.id,
        body.ids,
        body.folderId ?? null,
      ),
    };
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
    @Query('download') download?: string,
  ): Promise<AttachmentUrlDto> {
    return this.attachments.downloadUrl(user.id, id, download === 'true');
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename a file, move it, or both' })
  @ApiOkResponse({ type: AttachmentDto })
  async update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateAttachmentDto,
  ): Promise<AttachmentDto> {
    const updated = await this.attachments.update(user.id, id, body);

    return toAttachmentDto(updated, this.attachments.shareBaseUrl);
  }

  @Post(':id/share')
  @ApiOperation({ summary: 'Mint a link anybody holding it can download from' })
  @ApiOkResponse({ type: ShareLinkDto })
  share(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ShareLinkDto> {
    return this.attachments.share(user.id, id);
  }

  @Delete(':id/share')
  @ApiOperation({ summary: 'Revoke the share link, invalidating every copy' })
  @ApiOkResponse({ type: ShareLinkDto })
  unshare(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ShareLinkDto> {
    return this.attachments.unshare(user.id, id);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Take a file back out of the trash' })
  @ApiNoContentResponse()
  async restore(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.attachments.restore(user.id, id);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Move a file to the trash' })
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.attachments.trash(user.id, id);
  }

  @Delete(':id/permanent')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete a file and its bytes for good' })
  @ApiNoContentResponse()
  async purge(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.attachments.purge(user.id, id);
  }
}
