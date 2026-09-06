import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export const ATTACHMENT_SORTS = ['newest', 'oldest', 'largest'] as const;
export type AttachmentSort = (typeof ATTACHMENT_SORTS)[number];

export const ATTACHMENT_GROUPS = [
  'audio',
  'image',
  'document',
  'link',
] as const;
export type AttachmentGroup = (typeof ATTACHMENT_GROUPS)[number];

/** F10 §5: the file list is sortable by size and by date. */
export class QueryAttachmentsDto {
  @IsOptional()
  @IsIn(ATTACHMENT_GROUPS)
  kind?: AttachmentGroup;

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
