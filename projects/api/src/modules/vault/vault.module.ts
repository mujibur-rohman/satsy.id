import { Module } from '@nestjs/common';
import { AttachmentsModule } from '../attachments/attachments.module.js';
import { AuditModule } from '../audit/audit.module.js';
import { MemoriesModule } from '../memories/memories.module.js';
import { VaultCipher } from './vault-cipher.js';
import { VaultController } from './vault.controller.js';
import { VaultService } from './vault.service.js';

/**
 * F07. Depends on memories and attachments, and nothing depends on it except
 * the agent and the export — which keeps the direction of the graph the same
 * as the direction of the promise: the vault knows about ordinary storage, and
 * ordinary storage knows nothing about the vault beyond a boolean column.
 */
@Module({
  imports: [MemoriesModule, AttachmentsModule, AuditModule],
  controllers: [VaultController],
  providers: [VaultService, VaultCipher],
  exports: [VaultService, VaultCipher],
})
export class VaultModule {}
