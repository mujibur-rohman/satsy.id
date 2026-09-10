import type { Channel } from '../../../common/types/channel.type.js';
import type { UserPlan } from '../../../database/entities/index.js';

/**
 * What the dashboard is allowed to know about the signed-in account. Built by
 * hand rather than serialising the entity, so a column added to `users` never
 * appears in the API by accident.
 */
export class CurrentUserDto {
  id: string;
  email: string;
  /** Null until Google gives a name, or the user clears it. */
  displayName: string | null;
  /** IANA timezone, e.g. `Asia/Jakarta`. */
  timezone: string;
  locale: string;
  plan: UserPlan;
  planExpiresAt: string | null;
  /** Existing files remain downloadable until this deadline. */
  storagePurgeAt: string | null;
  primaryChannel: Channel;
  /** Null while the user is still in onboarding (F01 §4). */
  onboardedAt: string | null;
}
