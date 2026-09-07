import { IsIn, IsString } from 'class-validator';

export const EXPORT_FORMATS = ['json', 'csv'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

export class DataExportQueryDto {
  @IsIn(EXPORT_FORMATS)
  format: ExportFormat = 'json';
}

export class DeleteAccountDto {
  @IsString()
  confirmation: string;
}
