import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { Folder, SystemFolder } from '../../../database/entities/index.js';

/** Long enough for a real label, short enough to stay one line on a phone. */
export const FOLDER_NAME_MAX = 60;

const trimmed = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' ? value.trim() : value;

/**
 * `null` is a meaningful parent — it means the top level — so an absent field
 * and an explicit null have to stay distinguishable through validation.
 */
const nullableUuid = ({ value }: { value: unknown }): unknown =>
  value === null || value === '' || value === 'null' ? null : value;

export class FolderDto {
  id: string;
  name: string;
  parentId: string | null;
  /** Set on the four satsy files into by itself; those cannot be edited. */
  systemKind: SystemFolder | null;
  /** Live files sitting directly in this folder, not counting subfolders. */
  fileCount: number;
  createdAt: string;
  updatedAt: string;
  /** Set only in the trash listing. */
  deletedAt: string | null;
}

export class FolderListDto {
  folders: FolderDto[];
}

export class CreateFolderDto {
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(FOLDER_NAME_MAX)
  name: string;

  @IsOptional()
  @Transform(nullableUuid)
  @IsUUID()
  parentId?: string | null;
}

export class UpdateFolderDto {
  @IsOptional()
  @Transform(trimmed)
  @IsString()
  @MinLength(1)
  @MaxLength(FOLDER_NAME_MAX)
  name?: string;

  /** Explicit `null` moves the folder to the top level. */
  @IsOptional()
  @Transform(nullableUuid)
  @IsUUID()
  parentId?: string | null;
}

export class QueryFoldersDto {
  @IsOptional()
  @Transform(({ value }: { value: unknown }) => value === 'true' || value === true)
  @IsBoolean()
  trashed?: boolean;
}

export function toFolderDto(folder: Folder, fileCount = 0): FolderDto {
  return {
    id: folder.id,
    name: folder.name,
    parentId: folder.parentId,
    systemKind: folder.systemKind,
    fileCount,
    createdAt: folder.createdAt.toISOString(),
    updatedAt: folder.updatedAt.toISOString(),
    deletedAt: folder.deletedAt?.toISOString() ?? null,
  };
}
