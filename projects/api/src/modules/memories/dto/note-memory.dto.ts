import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Memory, MemoryKind } from '../../../database/entities/index.js';

export class CreateNoteMemoryDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(500)
  @MinLength(1)
  title: string;

  @IsString()
  @MaxLength(20_000)
  content: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(5)
  importance?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(20)
  @MaxLength(50, { each: true })
  tags?: string[];
}

export class UpdateNoteMemoryDto extends PartialType(CreateNoteMemoryDto) {}

export class QueryNoteMemoriesDto {
  @IsOptional()
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(200)
  q?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(200)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}

export class NoteMemoryDto {
  id: string;
  kind: MemoryKind;
  title: string;
  content: string;
  importance: number;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export class NoteMemoryPageDto {
  notes: NoteMemoryDto[];
  total: number;
  limit: number;
  offset: number;
}

export function toNoteMemoryDto(memory: Memory): NoteMemoryDto {
  const contentTitle = memory.content
    .replace(/^\[[^\]]+\]\s*/, '')
    .split('\n')[0]
    .trim();
  return {
    id: memory.id,
    kind: memory.kind,
    title: memory.summary?.trim() || contentTitle.slice(0, 80) || 'Tanpa judul',
    content: memory.content,
    importance: memory.importance,
    tags: memory.tags,
    createdAt: memory.createdAt.toISOString(),
    updatedAt: memory.updatedAt.toISOString(),
  };
}
