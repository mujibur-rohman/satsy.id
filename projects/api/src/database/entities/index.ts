import { Subscription } from './subscription.entity.js';
import { Payment } from './payment.entity.js';
import { EnergyUsage } from './energy-usage.entity.js';
import { AgentTurn } from './agent-turn.entity.js';
import { Attachment } from './attachment.entity.js';
import { Folder } from './folder.entity.js';
import { AuditLog } from './audit-log.entity.js';
import { ChannelLink } from './channel-link.entity.js';
import { ChannelLinkCode } from './channel-link-code.entity.js';
import { Item } from './item.entity.js';
import { Memory } from './memory.entity.js';
import { Message } from './message.entity.js';
import { UserPreference } from './user-preference.entity.js';
import { User } from './user.entity.js';
import { CalendarConnection } from './calendar-connection.entity.js';
import { CalendarEventLink } from './calendar-event-link.entity.js';
import { FinancialTransaction } from './financial-transaction.entity.js';
import { FinancialBudget } from './financial-budget.entity.js';
import { FinancialBudgetNotification } from './financial-budget-notification.entity.js';
import { DocumentJob } from './document-job.entity.js';

/**
 * Listed by hand rather than by glob: a glob resolves differently between
 * `src` under the dev runner and `dist` in production, and the failure mode is
 * a silent "entity metadata not found" at the first query.
 */
export const entities = [
  Subscription,
  Payment,
  EnergyUsage,
  AgentTurn,
  User,
  AuditLog,
  UserPreference,
  ChannelLink,
  ChannelLinkCode,
  Message,
  Item,
  Folder,
  Attachment,
  Memory,
  CalendarConnection,
  CalendarEventLink,
  FinancialTransaction,
  FinancialBudget,
  FinancialBudgetNotification,
  DocumentJob,
];

export * from './audit-log.entity.js';
export * from './channel-link.entity.js';
export * from './channel-link-code.entity.js';
export * from './item.entity.js';
export * from './memory.entity.js';
export * from './message.entity.js';
export * from './user-preference.entity.js';
export * from './user.entity.js';
export * from './calendar-connection.entity.js';
export * from './calendar-event-link.entity.js';

export * from './agent-turn.entity.js';

export * from './folder.entity.js';

export * from './attachment.entity.js';

export * from './energy-usage.entity.js';

export * from './subscription.entity.js';
export * from './payment.entity.js';
export * from './financial-transaction.entity.js';
export * from './financial-budget.entity.js';
export * from './financial-budget-notification.entity.js';
export * from './document-job.entity.js';
