export type ReplyPersona = 'ringkas' | 'ramah' | 'tegas';

/** One visual cue per structured chat reply; the Aide voice stays text only. */
export function responseHeading(label: string, emoji: string, persona: ReplyPersona = 'ramah'): string {
  return `*${persona === 'ringkas' ? '' : `${emoji} `}${label}*`;
}

export function responseField(label: string, value: string, emoji: string, persona: ReplyPersona = 'ramah'): string {
  return `${persona === 'ringkas' ? '' : `${emoji} `}${label}: ${value}`;
}

export function responseCard(heading: string, subject: string | undefined, fields: string[]): string {
  return [heading, '', subject, ...fields].filter((line, index) => line !== undefined && (line !== '' || index === 1))
    .join('\n');
}
