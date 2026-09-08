import { allowedTools, isMutation, toolsForAction, type Intent, type ConversationState } from './semantic-router.js';

export interface ToolEvidence {
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}
const readTools = new Set(['search_items', 'get_agenda', 'search_memory', 'search_files']);
export function decodeResult(raw: string): Record<string, unknown> {
  try {
    const result: unknown = JSON.parse(raw);
    if (result && typeof result === 'object' && !Array.isArray(result)) return result as Record<string, unknown>;
  } catch { /* malformed output is a failure, never a success */ }
  return { ok: false };
}
export function rows(result: Record<string, unknown>): Record<string, unknown>[] {
  return ['items', 'scheduled', 'open_tasks', 'memories', 'files'].flatMap((key) =>
    Array.isArray(result[key]) ? (result[key] as unknown[]).filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r)) : []);
}

export function permitsCall(intent: Intent, name: string, args: Record<string, unknown>, evidence: ToolEvidence[]): boolean {
  if (!allowedTools(intent).has(name)) return false;
  if (name === 'create_item') return intent.actions.some((a) => a.entity === args.kind && a.operation === 'create' && a.explicitMutation);
  if (['update_item', 'delete_item', 'complete_item', 'snooze_item', 'update_memory', 'delete_memory', 'download_file'].includes(name)) {
    // Re-read each turn. Persisted IDs are hints, never fresh authorization.
    const candidates = evidence.filter((e) => e.result.ok === true && readTools.has(e.name))
      .flatMap((e) => rows(e.result).map((row) => ({ row, tool: e.name })));
    const target = candidates.find(({ row }) => row.id === args.id);
    if (!target) return false;
    const entity = target.tool === 'search_memory' ? 'memory' : target.tool === 'search_files' ? 'file' : target.row.kind;
    if (!intent.actions.some((a) => a.entity === entity && toolsForAction(a).includes(name))) return false;
    if (name === 'update_item' && args.kind && args.kind !== entity) return false;
  }
  return true;
}

export function stateFromEvidence(intent: Intent, evidence: ToolEvidence[], text: string, now: Date): ConversationState {
  return {
    version: 1, at: now.toISOString(), actions: intent.actions,
    pendingQuestion: text.trimEnd().endsWith('?') ? text : null,
    results: evidence.filter((e) => e.result.ok === true && readTools.has(e.name)).slice(-8).map((e) => ({
      tool: e.name,
      ids: rows(e.result).flatMap((row) => typeof row.id === 'string' ? [row.id] : []).slice(0, 100),
      total: typeof e.result.total === 'number' ? e.result.total : typeof e.result.scheduled_total === 'number' ? e.result.scheduled_total : null,
      nextOffset: typeof e.result.next_offset === 'number' ? e.result.next_offset : typeof e.result.scheduled_next_offset === 'number' ? e.result.scheduled_next_offset : null,
    })),
  };
}

/** Mutation receipts are built from actual outcomes, not generated success claims. */
export function groundedReply(intent: Intent, evidence: ToolEvidence[], proposed: string, english: boolean, timezone = 'Asia/Jakarta'): string {
  const successful = evidence.filter((e) => e.result.ok === true);
  const changes = successful.filter((e) => !readTools.has(e.name) && e.name !== 'download_file');
  const failed = evidence.some((e) => e.result.ok !== true);
  const mutationRequested = intent.actions.some((a) => isMutation(a.operation));
  if (changes.length) {
    const labels: Record<string, string> = english
      ? { create_item: 'Saved', save_memory: 'Saved note', update_item: 'Updated', update_memory: 'Updated note', delete_item: 'Deleted', delete_memory: 'Deleted note', complete_item: 'Completed', snooze_item: 'Snoozed', update_preferences: 'Settings updated' }
      : { create_item: 'Tersimpan', save_memory: 'Catatan tersimpan', update_item: 'Diperbarui', update_memory: 'Catatan diperbarui', delete_item: 'Dihapus', delete_memory: 'Catatan dihapus', complete_item: 'Selesai', snooze_item: 'Ditunda', update_preferences: 'Pengaturan diperbarui' };
    const lines = changes.map((e) => {
      const previous = successful.flatMap((s) => rows(s.result)).find((row) => row.id === e.args.id);
      const title = e.result.title ?? previous?.title;
      // Only returned values establish what was stored, never request arguments.
      const kinds: Record<string, string> = english ? {} : { reminder: 'pengingat', task: 'tugas', event: 'acara', contact: 'kontak', note: 'catatan', fact: 'memori' };
      const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
        ? new Date(value).toLocaleString(english ? 'en-US' : 'id-ID', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' }) : value;
      const details = [title, kinds[String(e.result.kind)] ?? e.result.kind, date(e.result.due_at), e.result.recurrence,
        e.result.recurrence_until,
        typeof e.result.lead_minutes === 'number' ? `${e.result.lead_minutes} ${english ? 'minutes before' : 'menit sebelumnya'}` : null];
      return `${labels[e.name] ?? (english ? 'Done' : 'Selesai')}${details.filter(Boolean).length ? ': ' + details.filter(Boolean).join(' · ') : ''}.`;
    });
    if (failed) lines.push(english ? 'Some other steps failed. Those changes were not confirmed.' : 'Ada langkah lain yang gagal. Perubahan pada langkah itu belum terkonfirmasi.');
    return lines.join('\n');
  }
  if (failed) return english ? 'I could not complete that request. No changes were confirmed.' : 'Permintaan itu belum berhasil. Belum ada perubahan yang terkonfirmasi.';
  if (mutationRequested) return english ? 'No changes have been saved. Please specify the details or the item you mean.' : 'Belum ada perubahan yang disimpan. Tolong pastikan detail atau item yang dimaksud.';
  const needsRead = intent.actions.some((a) => ['read', 'download'].includes(a.operation));
  if (needsRead && !successful.length) return english ? 'I have not been able to check your data yet. Please try again.' : 'Datamu belum berhasil aku periksa. Coba lagi ya.';
  const lists = successful.filter((e) => ['search_items', 'get_agenda'].includes(e.name));
  if (lists.length && !mutationRequested && intent.actions.every((a) => ['reminder', 'task', 'event', 'contact', 'agenda'].includes(a.entity) && a.operation === 'read')) {
    const found = [...new Map(lists.flatMap((e) => rows(e.result)).map((row) => [row.id, row])).values()];
    const reportedTotal = Math.max(found.length, ...lists.map((e) => Number(e.result.total ?? e.result.scheduled_total ?? 0)));
    const selected = found.slice(0, intent.allResults ? found.length : intent.requestedLimit ?? 7);
    const lines = selected.map((row) => {
      const when = typeof row.due_at === 'string' ? new Date(row.due_at).toLocaleString(english ? 'en-US' : 'id-ID', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' }) : '';
      const states: Record<string, string> = english
        ? { terjadwal_belum_dikirim: 'scheduled', sudah_dikirim_belum_diselesaikan: 'sent, unfinished', ditunda: 'snoozed', selesai: 'done', belum_dimulai: 'not started', dikerjakan: 'in progress' }
        : { terjadwal_belum_dikirim: 'terjadwal', sudah_dikirim_belum_diselesaikan: 'sudah dikirim, belum selesai', ditunda: 'ditunda', selesai: 'selesai', belum_dimulai: 'belum dimulai', dikerjakan: 'dikerjakan' };
      return '• ' + [row.title, when, states[String(row.display_state)], row.contact_email, row.contact_phone,
        typeof row.lead_minutes === 'number' ? `${row.lead_minutes} ${english ? 'minutes before' : 'menit sebelumnya'}` : null].filter(Boolean).join(' — ');
    });
    const last = lists.at(-1)!.result;
    const more = reportedTotal > selected.length || last.scheduled_next_offset != null || last.task_next_offset != null || last.next_offset != null;
    return [(english ? `Showing ${selected.length} of ${reportedTotal} matching items.` : `Menampilkan ${selected.length} dari ${reportedTotal} data yang cocok.`), ...lines,
      ...(more ? [english ? 'There are more results. Ask to continue.' : 'Masih ada hasil lain. Kamu bisa minta lanjutannya.'] : [])].join('\n');
  }
  return proposed;
}
