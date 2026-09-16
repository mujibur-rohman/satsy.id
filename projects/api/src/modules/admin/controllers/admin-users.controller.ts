import {
  Body,
  Controller,
  DefaultValuePipe,
  Delete,
  Get,
  Ip,
  Param,
  ParseIntPipe,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { AdminActor } from '../decorators/admin-actor.decorator.js';
import { AdminOnly } from '../decorators/admin-only.decorator.js';
import {
  DeleteUserDto,
  GrantPlanDto,
  ReasonDto,
  UserFilterDto,
} from '../dto/admin-query.dto.js';
import { AdminUsersService } from '../services/admin-users.service.js';

@AdminOnly()
@Controller('admin/users')
export class AdminUsersController {
  constructor(private readonly users: AdminUsersService) {}

  @Get()
  list(@Query() filter: UserFilterDto) {
    return this.users.list(filter);
  }

  @Get(':id')
  detail(
    @Param('id', ParseUUIDPipe) id: string,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    return this.users.detail(id, actor, ip);
  }

  @Get(':id/audit')
  audit(
    @Param('id', ParseUUIDPipe) id: string,
    @Query('limit', new DefaultValuePipe(50), ParseIntPipe) limit: number,
  ) {
    return this.users.auditFor(id, Math.min(limit, 200));
  }

  @Post(':id/plan')
  grantPlan(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: GrantPlanDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    return this.users.grantPlan(id, body, actor, ip);
  }

  @Post(':id/reminders/resume')
  async resumeReminders(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ReasonDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    await this.users.resumeReminders(id, body.reason, actor, ip);

    return { ok: true };
  }

  @Post(':id/channels/:linkId/unlink')
  async unlink(
    @Param('id', ParseUUIDPipe) id: string,
    @Param('linkId', ParseUUIDPipe) linkId: string,
    @Body() body: ReasonDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    await this.users.unlinkChannel(id, linkId, body.reason, actor, ip);

    return { ok: true };
  }

  @Delete(':id')
  async remove(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: DeleteUserDto,
    @AdminActor() actor: string,
    @Ip() ip: string,
  ) {
    await this.users.deleteAccount(id, body, actor, ip);

    return { ok: true };
  }
}
