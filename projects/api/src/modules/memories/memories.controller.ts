import {
  Controller,
  Get,
  Query,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ApiCookieAuth,
  ApiOkResponse,
  ApiOperation,
  ApiServiceUnavailableResponse,
  ApiTags,
} from '@nestjs/swagger';
import { API_ERRORS } from '../../common/copy/api-errors.copy.js';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { MemorySearchDto, toMemoryHitDto } from './dto/memory-hit.dto.js';
import { SearchMemoriesDto } from './dto/search-memories.dto.js';
import { MemoriesService } from './memories.service.js';

/**
 * The "Pencarian" page of F10 §5 — the same hybrid search the agent runs, with
 * room to show more of each result.
 *
 * Read-only on purpose. Memories are written by the agent as it works, and a
 * form for adding them by hand would be a second way to fill the store that
 * nothing else knows the rules for (F06 §5).
 */
@ApiTags('memories')
@ApiCookieAuth('session')
@Controller('memories')
export class MemoriesController {
  constructor(private readonly memories: MemoriesService) {}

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
