import { OnboardingNeeds1759000000000 } from './1759000000000-OnboardingNeeds.js';
import { CalendarConnections1759100000000 } from './1759100000000-CalendarConnections.js';
import { CalendarWatch1759200000000 } from './1759200000000-CalendarWatch.js';
import { CalendarWriteSync1759300000000 } from './1759300000000-CalendarWriteSync.js';
import { ChannelUsername1759400000000 } from './1759400000000-ChannelUsername.js';
import { StorageRetention1759600000000 } from './1759600000000-StorageRetention.js';
import { ReminderInactivityPause1759800000000 } from './1759800000000-ReminderInactivityPause.js';
import { PaymentChannels1759900000000 } from './1759900000000-PaymentChannels.js';
import { PlanCancelUpgrade1760000000000 } from './1760000000000-PlanCancelUpgrade.js';
import { EnergyPlans1760100000000 } from './1760100000000-EnergyPlans.js';
import { AdminLastSeen1760200000000 } from './1760200000000-AdminLastSeen.js';
import { FinancialLedger1760300000000 } from './1760300000000-FinancialLedger.js';
import { FinanceMonthlyBudgets1760400000000 } from './1760400000000-FinanceMonthlyBudgets.js';
import { FinanceBudgetCadence1760600000000 } from './1760600000000-FinanceBudgetCadence.js';
import { FinanceAttachments1760700000000 } from './1760700000000-FinanceAttachments.js';
import { PdfTools1760800000000 } from './1760800000000-PdfTools.js';
import { ItemSourceIdempotency1760900000000 } from './1760900000000-ItemSourceIdempotency.js';
import { MemoryTitleSearch1761000000000 } from './1761000000000-MemoryTitleSearch.js';
import { AttachmentMetadata1761100000000 } from './1761100000000-AttachmentMetadata.js';
import { ConfirmFinancialTransactions1761200000000 } from './1761200000000-ConfirmFinancialTransactions.js';
import { FinanceDailyBudgetCadence1790380800000 } from './1790380800000-FinanceDailyBudgetCadence.js';
import { MaxGroups1790467200000 } from './1790467200000-MaxGroups.js';
import { WhatsAppGroups1790467200001 } from './1790467200001-WhatsAppGroups.js';
import { GroupWorkspaces1790553600000 } from './1790553600000-GroupWorkspaces.js';
import { EnergyPurchases1790553600001 } from './1790553600001-EnergyPurchases.js';
import { RemoveToolsFolder1790812800000 } from './1790812800000-RemoveToolsFolder.js';
import { AdminDocumentJobMetrics1790899200000 } from './1790899200000-AdminDocumentJobMetrics.js';
import { EnergyEmptyNotice1796601600000 } from './1796601600000-EnergyEmptyNotice.js';
import { LandingVisits1790985600000 } from './1790985600000-LandingVisits.js';
import { RemoveContacts1760500000000 } from './1760500000000-RemoveContacts.js';
import { FileFolders1759700000000 } from './1759700000000-FileFolders.js';
import { RemoveDocumentVault1758800000000 } from './1758800000000-RemoveDocumentVault.js';
import { PlanTiers1758900000000 } from './1758900000000-PlanTiers.js';
import { FileReads1758000000000 } from './1758000000000-FileReads.js';
import { RemoveProactive1758100000000 } from './1758100000000-RemoveProactive.js';
import { ReminderLeadTime1758200000000 } from './1758200000000-ReminderLeadTime.js';
import { TaskKanban1758300000000 } from './1758300000000-TaskKanban.js';
import { MemoryNotes1758400000000 } from './1758400000000-MemoryNotes.js';
import { RemoveItemNotes1758500000000 } from './1758500000000-RemoveItemNotes.js';
import { ContactDetails1758600000000 } from './1758600000000-ContactDetails.js';
import { DocumentVault1758700000000 } from './1758700000000-DocumentVault.js';
import { Attachments1757800000000 } from './1757800000000-Attachments.js';
import { TripayBilling1757900000000 } from './1757900000000-TripayBilling.js';
import { UsageBilling1757700000000 } from './1757700000000-UsageBilling.js';
import { RemoveMorningBrief1757600000000 } from './1757600000000-RemoveMorningBrief.js';
import { AgentTurns1757500000000 } from './1757500000000-AgentTurns.js';
import { InitialSchema1757000000000 } from './1757000000000-InitialSchema.js';
import { AuditLog1757100000000 } from './1757100000000-AuditLog.js';
import { OnboardingState1757200000000 } from './1757200000000-OnboardingState.js';
import { ReminderDelivery1757300000000 } from './1757300000000-ReminderDelivery.js';
import { Memories1757400000000 } from './1757400000000-Memories.js';

/**
 * Order matters and is the file order here, not the filename order on disk.
 * Listed by hand for the same reason as the entities.
 */
export const migrations = [
  InitialSchema1757000000000,
  AuditLog1757100000000,
  OnboardingState1757200000000,
  ReminderDelivery1757300000000,
  Memories1757400000000,
  AgentTurns1757500000000,
  RemoveMorningBrief1757600000000,
  UsageBilling1757700000000,
  Attachments1757800000000,
  TripayBilling1757900000000,
  FileReads1758000000000,
  RemoveProactive1758100000000,
  ReminderLeadTime1758200000000,
  TaskKanban1758300000000,
  MemoryNotes1758400000000,
  RemoveItemNotes1758500000000,
  ContactDetails1758600000000,
  DocumentVault1758700000000,
  RemoveDocumentVault1758800000000,
  PlanTiers1758900000000,
  OnboardingNeeds1759000000000,
  CalendarConnections1759100000000,
  CalendarWatch1759200000000,
  CalendarWriteSync1759300000000,
  ChannelUsername1759400000000,
  StorageRetention1759600000000,
  FileFolders1759700000000,
  ReminderInactivityPause1759800000000,
  PaymentChannels1759900000000,
  PlanCancelUpgrade1760000000000,
  EnergyPlans1760100000000,
  AdminLastSeen1760200000000,
  FinancialLedger1760300000000,
  FinanceMonthlyBudgets1760400000000,
  RemoveContacts1760500000000,
  FinanceBudgetCadence1760600000000,
  FinanceAttachments1760700000000,
  PdfTools1760800000000,
  ItemSourceIdempotency1760900000000,
  MemoryTitleSearch1761000000000,
  AttachmentMetadata1761100000000,
  ConfirmFinancialTransactions1761200000000,
  FinanceDailyBudgetCadence1790380800000,
  MaxGroups1790467200000,
  WhatsAppGroups1790467200001,
  GroupWorkspaces1790553600000,
  EnergyPurchases1790553600001,
  RemoveToolsFolder1790812800000,
  AdminDocumentJobMetrics1790899200000,
  LandingVisits1790985600000,
  EnergyEmptyNotice1796601600000,
];
