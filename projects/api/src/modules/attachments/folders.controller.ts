import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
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
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { canAccessStoredFiles } from '../users/plan.js';
import {
  CreateFolderDto,
  FolderDto,
  FolderListDto,
  QueryFoldersDto,
  UpdateFolderDto,
} from './dto/folder.dto.js';
import { FoldersService } from './folders.service.js';

/**
 * Folders of the file manager (F10 §5).
 *
 * The four satsy files into are listed here like any other folder rather than
 * being special-cased into the response: to the dashboard they are folders,
 * and only their `systemKind` says which actions are refused.
 */
@ApiTags('folders')
@ApiCookieAuth('session')
@Controller('folders')
export class FoldersController {
  constructor(private readonly folders: FoldersService) {}

  @Get()
  @ApiOperation({ summary: 'Every folder of the account, or the trashed ones' })
  @ApiOkResponse({ type: FolderListDto })
  async list(
    @CurrentUser() user: User,
    @Query() query: QueryFoldersDto,
  ): Promise<FolderListDto> {
    this.assertAllowed(user);

    return {
      folders: query.trashed
        ? await this.folders.trashed(user.id)
        : await this.folders.list(user.id),
    };
  }

  @Get(':id/path')
  @ApiOperation({ summary: 'The breadcrumb from the top down to this folder' })
  @ApiOkResponse({ type: FolderListDto })
  async path(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<FolderListDto> {
    this.assertAllowed(user);

    return { folders: await this.folders.breadcrumb(user.id, id) };
  }

  @Post()
  @ApiOperation({ summary: 'Create a folder' })
  @ApiOkResponse({ type: FolderDto })
  create(
    @CurrentUser() user: User,
    @Body() body: CreateFolderDto,
  ): Promise<FolderDto> {
    this.assertAllowed(user);

    return this.folders.create(user.id, body);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename a folder, move it, or both' })
  @ApiOkResponse({ type: FolderDto })
  update(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateFolderDto,
  ): Promise<FolderDto> {
    this.assertAllowed(user);

    return this.folders.update(user.id, id, body);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Move a folder and its contents to the trash' })
  @ApiNoContentResponse()
  async trash(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    this.assertAllowed(user);
    await this.folders.trash(user.id, id);
  }

  @Post(':id/restore')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Take a folder back out of the trash' })
  @ApiNoContentResponse()
  async restore(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    this.assertAllowed(user);
    await this.folders.restore(user.id, id);
  }

  private assertAllowed(user: User): void {
    if (!canAccessStoredFiles(user)) {
      throw new ForbiddenException(API_ERRORS.mediaNeedsPro);
    }
  }
}
