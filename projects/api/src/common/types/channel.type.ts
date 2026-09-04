/**
 * The channels satsy speaks on. Kept outside the entities because the channel
 * gateway and the workers need the same union without importing the database
 * layer (02-arsitektur-teknis.md §3.1).
 */
export const CHANNELS = ['telegram', 'whatsapp'] as const;

export type Channel = (typeof CHANNELS)[number];
