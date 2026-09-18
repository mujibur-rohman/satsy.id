import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { User } from '../../database/entities/index.js';
import { CurrentUser } from '../auth/decorators/current-user.decorator.js';
import { PDF_CAPABILITIES } from './pdf-catalog.js';
import { CreateDocumentJobDto, DocumentJobQueryDto } from './dto/document-job.dto.js';
import { DocumentsService } from './documents.service.js';

@ApiTags('pdf-tools')
@ApiCookieAuth('session')
@Controller('pdf-tools')
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  @Get('capabilities')
  @ApiOperation({ summary: 'The supported PDF01–PDF12 catalog' })
  capabilities() { return { capabilities: PDF_CAPABILITIES }; }

  @Get('jobs')
  list(@CurrentUser() user: User, @Query() query: DocumentJobQueryDto) {
    return this.documents.list(user.id, query.limit);
  }

  @Get('jobs/:id')
  get(@CurrentUser() user: User, @Param('id', ParseUUIDPipe) id: string) {
    return this.documents.get(user.id, id);
  }

  @Post('jobs')
  create(@CurrentUser() user: User, @Body() body: CreateDocumentJobDto) {
    return this.documents.create(user, body);
  }
}
