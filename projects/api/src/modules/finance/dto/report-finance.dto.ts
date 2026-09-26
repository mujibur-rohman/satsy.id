import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsOptional } from 'class-validator';

/** Query strings carry `?transactions=true`, not a JSON boolean. */
const flag = ({ value }: { value: unknown }): unknown =>
  value === 'true' || value === '1'
    ? true
    : value === 'false' || value === '0'
      ? false
      : value;

/**
 * The report describes a whole period, so it deliberately takes no category or
 * search filter: the appendix must add up to the summary printed above it.
 */
export class ReportFinanceDto {
  @ApiPropertyOptional() @IsOptional() @IsDateString() from?: string;
  @ApiPropertyOptional() @IsOptional() @IsDateString() to?: string;

  /** Append the full transaction list after the summary pages. */
  @ApiPropertyOptional({ description: 'Sertakan lampiran daftar transaksi.' })
  @IsOptional()
  @Transform(flag)
  @IsBoolean()
  transactions?: boolean;
}
