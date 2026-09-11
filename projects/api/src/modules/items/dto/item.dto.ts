import type {
  Item,
  ItemCreator,
  ItemKind,
  ItemStatus,
} from '../../../database/entities/index.js';

export class ItemDto {
  id: string;
  kind: ItemKind;
  status: ItemStatus;
  sortOrder: number;
  title: string;
  body: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  contactCompany: string | null;
  dueAt: string | null;
  endsAt: string | null;
  allDay: boolean;
  recurrence: string | null;
  recurrenceUntil: string | null;
  /** Minutes before `dueAt` for the heads-up; null means no advance notice. */
  leadMinutes: number | null;
  priority: number | null;
  tags: string[];
  targetContactId: string | null;
  targetLabel: string | null;
  snoozedUntil: string | null;
  completedAt: string | null;
  sourceMessageId: string | null;
  createdBy: ItemCreator;
  createdAt: string;
  updatedAt: string;
}

export class ItemPageDto {
  items: ItemDto[];
  /** Rows matching the filter, not rows returned — the list is paginated (F10 §9). */
  total: number;
  limit: number;
  offset: number;
}

export class ItemTagDto {
  tag: string;
  /** How many of the caller's items carry it, for ordering the list. */
  count: number;
}

export class ItemTagPageDto {
  tags: ItemTagDto[];
}

/** Small aggregate used by the persistent dashboard navigation. */
export class ItemNavigationCountsDto {
  today: number;
  reminders: number;
  tasks: number;
}

export function toItemDto(item: Item): ItemDto {
  return {
    id: item.id,
    kind: item.kind,
    status: item.status,
    sortOrder: item.sortOrder,
    title: item.title,
    body: item.body,
    contactEmail: item.contactEmail,
    contactPhone: item.contactPhone,
    contactCompany: item.contactCompany,
    dueAt: item.dueAt?.toISOString() ?? null,
    endsAt: item.endsAt?.toISOString() ?? null,
    allDay: item.allDay,
    recurrence: item.recurrence,
    recurrenceUntil: item.recurrenceUntil?.toISOString() ?? null,
    leadMinutes: item.leadMinutes,
    priority: item.priority,
    tags: item.tags,
    targetContactId: item.targetContactId,
    targetLabel: item.targetLabel,
    snoozedUntil: item.snoozedUntil?.toISOString() ?? null,
    completedAt: item.completedAt?.toISOString() ?? null,
    sourceMessageId: item.sourceMessageId,
    createdBy: item.createdBy,
    createdAt: item.createdAt.toISOString(),
    updatedAt: item.updatedAt.toISOString(),
  };
}
