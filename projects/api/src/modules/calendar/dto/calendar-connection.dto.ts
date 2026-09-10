import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class CalendarConnectionDto {
  @ApiProperty()
  available: boolean;

  @ApiProperty()
  entitled: boolean;

  @ApiProperty()
  connected: boolean;

  @ApiProperty()
  writeEnabled: boolean;

  @ApiPropertyOptional({ nullable: true })
  accountEmail: string | null;

  @ApiPropertyOptional({ nullable: true })
  status: string | null;

  @ApiPropertyOptional({ nullable: true })
  lastSyncedAt: string | null;
}
