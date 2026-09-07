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
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { MemorySearchDto, toMemoryHitDto } from './dto/memory-hit.dto.js';
import {
  CreateNoteMemoryDto,
  NoteMemoryDto,
  NoteMemoryPageDto,
  QueryNoteMemoriesDto,
  toNoteMemoryDto,
  UpdateNoteMemoryDto,
} from './dto/note-memory.dto.js';
import { SearchMemoriesDto } from './dto/search-memories.dto.js';
import { MemoriesService } from './memories.service.js';

/**
 * The "Pencarian" page of F10 §5 — the same hybrid search the agent runs, with
 * room to show more of each result.
 *
 * The Catatan page lists every active memory. New records created there use
 * kind `note`, while existing facts, preferences and imported chunks remain
 * visible and editable.
 */
@ApiTags('memories')
@ApiCookieAuth('session')
@Controller('memories')
export class MemoriesController {
  constructor(private readonly memories: MemoriesService) {}

  @Get()
  @ApiOperation({ summary: 'List memories for the notes page' })
  @ApiOkResponse({ type: NoteMemoryPageDto })
  async listNotes(
    @CurrentUser() user: User,
    @Query() query: QueryNoteMemoriesDto,
  ): Promise<NoteMemoryPageDto> {
    const limit = query.limit ?? 50;
    const offset = query.offset ?? 0;
    const [notes, total] = await this.memories.listNotes(
      user.id,
      query.q,
      limit,
      offset,
    );

    return { notes: notes.map(toNoteMemoryDto), total, limit, offset };
  }

  @Post()
  @ApiOperation({ summary: 'Create a note memory' })
  @ApiCreatedResponse({ type: NoteMemoryDto })
  async createNote(
    @CurrentUser() user: User,
    @Body() body: CreateNoteMemoryDto,
  ): Promise<NoteMemoryDto> {
    return toNoteMemoryDto(await this.memories.createNote(user, body));
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update a memory' })
  @ApiOkResponse({ type: NoteMemoryDto })
  async updateNote(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateNoteMemoryDto,
  ): Promise<NoteMemoryDto> {
    return toNoteMemoryDto(await this.memories.updateNote(user.id, id, body));
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft delete a memory' })
  @ApiNoContentResponse()
  removeNote(
    @CurrentUser() user: User,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.memories.removeNote(user.id, id);
  }

  @Get('search')
  @ApiOperation({ summary: 'Search memories, vector and full text fused' })
  @ApiOkResponse({ type: MemorySearchDto })
  @ApiServiceUnavailableResponse({
    description: 'The embedding model is not configured on this server',
  })
  async search(
    @CurrentUser() user: User,
    @Query() query: SearchMemoriesDto,
  ): Promise<MemorySearchDto> {
    if (!this.memories.isConfigured) {
      throw new ServiceUnavailableException(API_ERRORS.agentNotConfigured);
    }

    const hits = await this.memories.search(user.id, query.q, query.limit);

    return { query: query.q, hits: hits.map(toMemoryHitDto) };
  }
}
