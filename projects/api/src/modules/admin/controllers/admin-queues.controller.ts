import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Ip,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { IsOptional, IsString } from 'class-validator';
import { AdminActor } from '../decorators/admin-actor.decorator.js';
import { AdminOnly } from '../decorators/admin-only.decorator.js';
import { QueueJobsDto, ReasonDto } from '../dto/admin-query.dto.js';
import { AdminAuditService } from '../services/admin-audit.service.js';
import {
  AdminQueuesService,
  PROTECTED_QUEUES,
} from '../services/admin-queues.service.js';

/** Pausing `reminders` holds back the one thing the product promises to deliver. */
class PauseQueueDto extends ReasonDto {
  @IsOptional()
  @IsString()
  confirmName?: string;
}

@AdminOnly()
@Controller('admin/queues')
export class AdminQueuesController {
  constructor(
    private readonly queues: AdminQueuesService,
    private readonly audit: AdminAuditService,
  ) {}

  @Get()
  counts() {
    return this.queues.counts();
  }

  @Get(':name/jobs')
  jobs(@Param('name') name: string, @Query() query: QueueJobsDto) {
    return this.queues.jobs(name, query.state, query.page, query.limit);
  }

  @Get(':name/throughput')
  throughput(@Param('name') name: string) {
    return this.queues.throughput(name);
  }

  @Post(':name/jobs/:id/retry')
  async retry(
    @Param('name') name: string,
    @Param('id') id: string,
    @Body() body: ReasonDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    await this.audit.record({
      actor,
      action: 'admin_action',
      target: `queue:${name}:job:${id}`,
      metadata: { op: 'retry_job', reason: body.reason },
      ipAddress: ip,
    });
    await this.queues.retry(name, id);

    return { ok: true };
  }

  @Post(':name/retry-failed')
  async retryFailed(
    @Param('name') name: string,
    @Body() body: ReasonDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    await this.audit.record({
      actor,
      action: 'admin_action',
      target: `queue:${name}`,
      metadata: { op: 'retry_failed', reason: body.reason },
      ipAddress: ip,
    });

    return { retried: await this.queues.retryFailed(name) };
  }

  @Delete(':name/jobs/:id')
  async remove(
    @Param('name') name: string,
    @Param('id') id: string,
    @Query('reason') reason: string,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    if (!reason || reason.length < 5) {
      throw new BadRequestException('Alasan wajib diisi');
    }

    await this.audit.record({
      actor,
      action: 'admin_action',
      target: `queue:${name}:job:${id}`,
      metadata: { op: 'remove_job', reason },
      ipAddress: ip,
    });
    await this.queues.remove(name, id);

    return { ok: true };
  }

  @Post(':name/pause')
  async pause(
    @Param('name') name: string,
    @Body() body: PauseQueueDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    if (PROTECTED_QUEUES.has(name) && body.confirmName !== name) {
      throw new BadRequestException(
        `Ketik "${name}" untuk memastikan: menjeda antrian ini menahan pengingat pengguna`,
      );
    }

    await this.audit.record({
      actor,
      action: 'admin_action',
      target: `queue:${name}`,
      metadata: { op: 'pause_queue', reason: body.reason },
      ipAddress: ip,
    });
    await this.queues.pause(name);

    return { ok: true };
  }

  @Post(':name/resume')
  async resume(
    @Param('name') name: string,
    @Body() body: ReasonDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    await this.audit.record({
      actor,
      action: 'admin_action',
      target: `queue:${name}`,
      metadata: { op: 'resume_queue', reason: body.reason },
      ipAddress: ip,
    });
    await this.queues.resume(name);

    return { ok: true };
  }
}
