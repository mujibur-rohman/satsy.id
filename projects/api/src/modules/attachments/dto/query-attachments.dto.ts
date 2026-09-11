import { Transform, Type } from 'class-transformer';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const ATTACHMENT_SORTS = ['newest', 'oldest', 'largest', 'name'] as const;
export type AttachmentSort = (typeof ATTACHMENT_SORTS)[number];

export const ATTACHMENT_GROUPS = [
  'audio',
  'image',
  'document',
  'link',
] as const;
export type AttachmentGroup = (typeof ATTACHMENT_GROUPS)[number];

/** The listing is filterable by folder and by kind, and sortable four ways. */
export class QueryAttachmentsDto {
  @IsOptional()
  @IsIn(ATTACHMENT_GROUPS)
  kind?: AttachmentGroup;

  /**
   * A folder id, or the literal `root` for files that belong to no folder.
   * Left out, the listing spans the whole account — the "all files" view.
   */
  @IsOptional()
  @IsString()
  @MaxLength(40)
  folderId?: string;

  @IsOptional()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @MaxLength(200)
  search?: string;

  @IsOptional()
  @IsIn(ATTACHMENT_SORTS)
  sort?: AttachmentSort;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset?: number;
}
