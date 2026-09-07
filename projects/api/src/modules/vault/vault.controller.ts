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
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiNotFoundResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import {
  AttachmentPageDto,
  AttachmentUrlDto,
  toAttachmentDto,
} from '../attachments/dto/attachment.dto.js';
import {
  CreateVaultEntryDto,
  MarkVaultDto,
  OpenedVaultEntryDto,
  QueryVaultDto,
  UpdateVaultEntryDto,
  VaultEntryDto,
  VaultEntryPageDto,
  VaultStorageDto,
  toOpenedVaultEntryDto,
  toVaultEntryDto,
} from './dto/vault.dto.js';
import { VaultService } from './vault.service.js';

/**
 * The Brankas page of F07 and F10 §5.
 *
 * Two things about the shape of this controller are the feature rather than an
 * accident. Listing never returns content, so the page can be rendered without
 * revealing anything; and opening an entry is a POST, not a GET, because a
 * GET is the kind of thing a browser prefetches, a proxy caches and a history
 * panel remembers — none of which should ever have happened to somebody's bank
 * number without them asking for it.
 */
@ApiTags('vault')
@ApiCookieAuth('session')
@Controller('vault')
export class VaultController {
  constructor(private readonly vault: VaultService) {}

  @Get()
  @ApiOperation({ summary: 'List vault entries — titles and tags, no content' })
  @ApiOkResponse({ type: VaultEntryPageDto })
  async list(
    @CurrentUser() user: User,
    @Query() query: QueryVaultDto,
  ): Promise<VaultEntryPageDto> {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const [entries, total] = await this.vault.list(
      user.id,
      query.q,
      limit,
      offset,
    );

    return { entries: entries.map(toVaultEntryDto), total, limit, offset };
  }

  @Get('storage')
  @ApiOperation({ summary: 'Attachment storage used against the plan limit' })
  @ApiOkResponse({ type: VaultStorageDto })
  storage(@CurrentUser() user: User): Promise<VaultStorageDto> {
    return this.vault.storageUsage(user);
  }

  @Get('files')
  @ApiOperation({ summary: 'Files kept in the vault, newest first' })
  @ApiOkResponse({ type: AttachmentPageDto })
  async listFiles(
    @CurrentUser() user: User,
    @Query() query: QueryVaultDto,
  ): Promise<AttachmentPageDto> {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const [files, total] = await this.vault.listFiles(user.id, limit, offset);

    return { attachments: files.map(toAttachmentDto), total, limit, offset };
  }

  @Post()
  @ApiOperation({ summary: 'Put something in the vault' })
  @ApiCreatedResponse({ type: VaultEntryDto })
  @ApiServiceUnavailableResponse({
    description: 'No encryption key is configured on this server',
  })
  async create(
    @CurrentUser() user: User,
    @Body() body: CreateVaultEntryDto,
  ): Promise<VaultEntryDto> {
    return toVaultEntryDto(await this.vault.create(user, body));
  }

  @Post(':id/open')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Decrypt one entry — recorded in the audit log' })
  @ApiOkResponse({ type: OpenedVaultEntryDto })
  @ApiNotFoundResponse({ description: 'No such entry, or it is not in the vault' })
  async open(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OpenedVaultEntryDto> {
    return toOpenedVaultEntryDto(await this.vault.open(user, id, 'dashboard'));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Edit a vault entry' })
  @ApiOkResponse({ type: VaultEntryDto })
  async update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateVaultEntryDto,
  ): Promise<VaultEntryDto> {
    return toVaultEntryDto(await this.vault.update(user, id, body));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft delete a vault entry' })
  @ApiNoContentResponse()
  remove(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.vault.remove(user, id);
  }

  @Post('memories/:id')
  @ApiOperation({ summary: 'Move an existing memory into or out of the vault' })
  @ApiOkResponse({ type: VaultEntryDto })
  @HttpCode(HttpStatus.OK)
  async setMemoryVault(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: MarkVaultDto,
  ): Promise<VaultEntryDto> {
    const memory = body.isVault
      ? await this.vault.mark(user, id)
      : await this.vault.unmark(user, id);

    return toVaultEntryDto(memory);
  }

  @Patch('files/:id')
  @ApiOperation({ summary: 'Move a file into or out of the vault' })
  @ApiOkResponse({ type: AttachmentPageDto })
  async setFileVault(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: MarkVaultDto,
  ) {
    return toAttachmentDto(await this.vault.markFile(user, id, body.isVault));
  }

  @Post('files/:id/url')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'A short-lived link to a vault file — recorded in the audit log',
  })
  @ApiOkResponse({ type: AttachmentUrlDto })
  fileUrl(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<AttachmentUrlDto> {
    return this.vault.fileUrl(user, id, 'dashboard');
  }
}
