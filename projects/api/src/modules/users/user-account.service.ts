import { Injectable } from '@nestjs/common';
import type { User } from '../../database/entities/index.js';
import { AuditLogService } from '../audit/audit-log.service.js';
import type {
  UpdateUserAccountDto,
  UserAccountDto,
} from './dto/user-account.dto.js';
import { UsersRepository } from './users.repository.js';

@Injectable()
export class UserAccountService {
  constructor(
    private readonly users: UsersRepository,
    private readonly audit: AuditLogService,
  ) {}

  async update(
    actor: User,
    patch: UpdateUserAccountDto,
  ): Promise<UserAccountDto> {
    if (patch.displayName !== actor.displayName) {
      await this.users.updateDisplayName(actor.id, patch.displayName);
      await this.audit.record({
        userId: actor.id,
        actor: 'user',
        action: 'account_change',
        target: 'user_account',
        // Do not duplicate a person's name in the audit trail.
        metadata: { fields: ['displayName'] },
      });
    }

    return { email: actor.email, displayName: patch.displayName };
  }
}
