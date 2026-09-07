import { PartialType } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Memory } from '../../../database/entities/index.js';
import type { OpenedVaultEntry } from '../vault.service.js';

export class CreateVaultEntryDto {
  @IsString()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @MaxLength(500)
  @MinLength(1)
  title: string;

  @IsString()
  @MaxLength(20_000)
  @MinLength(1)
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

export class UpdateVaultEntryDto extends PartialType(CreateVaultEntryDto) {}

export class MarkVaultDto {
  @IsBoolean()
  isVault: boolean;
}

export class QueryVaultDto {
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

/**
 * A vault entry as the list sees it: the label, never the secret.
 *
 * There is no `content` field here, and that is not an omission to be tidied
 * up later — F07 §4 makes opening an entry a separate, logged act, and a list
 * endpoint that quietly carried the contents would make the log a fiction.
 */
export class VaultEntryDto {
  id: string;
  title: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export class VaultEntryPageDto {
  entries: VaultEntryDto[];
  total: number;
  limit: number;
  offset: number;
}

/** The result of a deliberate open. The only shape that carries plaintext. */
export class OpenedVaultEntryDto extends VaultEntryDto {
  content: string;
}

export class VaultStorageDto {
  /** Bytes kept for this account, counting one object per distinct file. */
  usedBytes: number;
  /** The plan's ceiling. Zero on the free plan, where nothing is retained. */
  limitBytes: number;
  fileCount: number;
}

export function toVaultEntryDto(memory: Memory): VaultEntryDto {
  return {
    id: memory.id,
    title: memory.summary?.trim() || 'Tanpa judul',
    tags: memory.tags,
    createdAt: memory.createdAt.toISOString(),
    updatedAt: memory.updatedAt.toISOString(),
  };
}

export function toOpenedVaultEntryDto(
  entry: OpenedVaultEntry,
): OpenedVaultEntryDto {
  return {
    id: entry.id,
    title: entry.title,
    content: entry.content,
    tags: entry.tags,
    createdAt: entry.createdAt.toISOString(),
    updatedAt: entry.updatedAt.toISOString(),
  };
}
