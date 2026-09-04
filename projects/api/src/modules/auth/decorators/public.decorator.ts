import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'satsy:isPublic';

/**
 * Opens a route to unauthenticated callers. The guard is global, so anything
 * without this decorator requires a session — new routes are private by
 * forgetting to do anything, which is the safe direction.
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
