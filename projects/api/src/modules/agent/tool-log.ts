import { rows } from './turn-evidence.js';

const OPERATIONS: Record<string, string> = {
  create_item: 'create', update_item: 'update', delete_item: 'delete',
  complete_item: 'complete', snooze_item: 'snooze', search_items: 'read', get_agenda: 'read',
  save_memory: 'create', update_memory: 'update', delete_memory: 'delete', search_memory: 'read',
  search_files: 'read', download_file: 'download', rename_file: 'update', move_file: 'update', caption_file: 'update', delete_file: 'delete', update_preferences: 'update',
};

const MAX_PAYLOAD = 2000;

/**
 * One line per executed tool call, shaped like intent_route's `entity:operation`
 * so the router's prediction and what the model actually did can be joined on
 * `messageId`. Arguments and results carry user data (titles, notes),
 * so they are only included when AGENT_TOOL_LOG_PAYLOAD is on.
 */
export function toolLogLine(input: {
  messageId?: string;
  userId: string;
  mode?: string;
  turn: number;
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
  blocked: boolean;
  latencyMs: number;
  payload: boolean;
}): string {
  const { args, result } = input;
  const found = rows(result);
  return JSON.stringify({
    event: 'agent_tool',
    messageId: input.messageId,
    userId: input.userId,
    mode: input.mode ?? 'off',
    turn: input.turn,
    tool: input.name,
    type: entityOf(input.name, args, result, found),
    action: OPERATIONS[input.name] ?? 'unknown',
    ok: result.ok === true,
    blocked: input.blocked,
    code: typeof result.code === 'string' ? result.code : undefined,
    reason: typeof result.reason === 'string' ? result.reason : undefined,
    targetId: typeof args.id === 'string' ? args.id : undefined,
    resultId: typeof result.id === 'string' ? result.id : undefined,
    matches: found.length || undefined,
    latencyMs: input.latencyMs,
    ...(input.payload ? { args: clip(args), result: clip(result) } : {}),
  });
}

function entityOf(name: string, args: Record<string, unknown>, result: Record<string, unknown>,
  found: Record<string, unknown>[]): string {
  if (name.endsWith('_memory')) return 'memory';
  if (name.endsWith('_file') || name.endsWith('_files')) return 'file';
  if (name === 'update_preferences') return 'settings';
  if (name === 'get_agenda') return 'agenda';
  const kind = result.kind ?? args.kind ?? found[0]?.kind;
  return typeof kind === 'string' ? kind : 'item';
}

function clip(value: unknown): unknown {
  const text = JSON.stringify(value);
  return text.length > MAX_PAYLOAD ? `${text.slice(0, MAX_PAYLOAD)}…` : value;
}
