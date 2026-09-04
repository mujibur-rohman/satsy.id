import { ApiProperty } from '@nestjs/swagger';

export class LivenessDto {
  @ApiProperty({ example: 'ok' })
  status!: 'ok';

  @ApiProperty({
    example: 128,
    description: 'How long the process has been running, in seconds',
  })
  uptimeSeconds!: number;

  @ApiProperty({ example: '2026-09-04T09:30:00.000Z', format: 'date-time' })
  timestamp!: string;
}
