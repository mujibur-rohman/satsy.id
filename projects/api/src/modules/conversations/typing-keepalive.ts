/**
 * Keeps the chat's "typing" indicator on while `work` runs.
 *
 * It is shown at once, repeated every `everyMs` (channels clear it after a
 * few seconds), and stopped as soon as `work` settles. The indicator is best
 * effort: a channel that refuses it never fails or delays the reply.
 *
 * @example
 * const reply = await whileTyping(
 *   () => adapter.typing(chatId),
 *   () => agent.respond(request),
 *   4000,
 * );
 */
export async function whileTyping<T>(
  show: () => Promise<void>,
  work: () => Promise<T>,
  everyMs: number,
): Promise<T> {
  const ping = (): void => {
    try {
      show().catch(() => undefined);
    } catch {
      // A synchronous failure is ignored the same way.
    }
  };
  ping();
  const timer = setInterval(ping, everyMs);
  try {
    return await work();
  } finally {
    clearInterval(timer);
  }
}
