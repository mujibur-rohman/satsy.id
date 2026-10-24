import { recurrenceText } from './recurrence-text.js';
import { allowedTools, isMutation, toolsForAction, type Intent, type ConversationState } from './semantic-router.js';
import { responseCard, responseField, responseHeading, type ReplyPersona } from './response-heading.js';

export interface ToolEvidence {
  name: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}
const readTools = new Set(['search_items', 'get_agenda', 'search_memory', 'search_files', 'search_financial_transactions', 'search_financial_transactions_by_time', 'get_financial_report', 'get_largest_financial_expense', 'list_financial_budgets']);
export function decodeResult(raw: string): Record<string, unknown> {
  try {
    const result: unknown = JSON.parse(raw);
    if (result && typeof result === 'object' && !Array.isArray(result)) return result as Record<string, unknown>;
  } catch { /* malformed output is a failure, never a success */ }
  return { ok: false };
}
export function rows(result: Record<string, unknown>): Record<string, unknown>[] {
  return ['items', 'scheduled', 'open_tasks', 'memories', 'files', 'transactions', 'budgets'].flatMap((key) =>
    Array.isArray(result[key]) ? (result[key] as unknown[]).filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r)) : []);
}

export function permitsCall(intent: Intent, name: string, args: Record<string, unknown>, evidence: ToolEvidence[]): boolean {
  if (!allowedTools(intent).has(name)) return false;
  if (name === 'create_financial_transaction' || name === 'create_financial_budget') {
    const requested = intent.actions.filter((action) => action.entity === (name === 'create_financial_budget' ? 'budget' : 'finance') && action.operation === 'create' && action.explicitMutation).length;
    const done = evidence.filter((entry) => entry.result.ok === true &&
      (name === 'create_financial_budget' ? entry.name === name : ['create_financial_transaction', 'create_financial_transactions'].includes(entry.name))).length;
    return done < requested;
  }
  if (name === 'create_financial_transactions') {
    return Array.isArray(args.transactions) && args.transactions.length >= 2 &&
      !evidence.some((entry) => ['create_financial_transaction', 'create_financial_transactions'].includes(entry.name) && entry.result.ok === true);
  }
  if (name === 'delete_financial_transactions') {
    const ids = args.ids;
    const searches = evidence.filter((entry) => ['search_financial_transactions', 'search_financial_transactions_by_time'].includes(entry.name) && entry.result.ok === true);
    const found = new Set(searches
      .flatMap((entry) => rows(entry.result).map((row) => row.id)));
    const alreadyDeleted = new Set(evidence.filter((entry) => entry.name === name && entry.result.ok === true)
      .flatMap((entry) => Array.isArray(entry.args.ids) ? entry.args.ids : []));
    if (intent.allResults && searches.some((entry) => Number(entry.result.total) > found.size)) return false;
    return Array.isArray(ids) && ids.length >= 2 && ids.length <= 30 && new Set(ids).size === ids.length &&
      ids.every((id) => found.has(id) && !alreadyDeleted.has(id));
  }
  if (name === 'create_item') {
    const requested = intent.actions.filter((a) =>
      a.entity === args.kind && a.operation === 'create' && a.explicitMutation).length;
    const completed = evidence.filter((entry) =>
      entry.name === 'create_item' && entry.result.ok === true &&
      (entry.result.kind ?? entry.args.kind) === args.kind).length;
    return completed < requested;
  }
  if (['update_item', 'delete_item', 'complete_item', 'snooze_item', 'update_memory', 'delete_memory', 'download_file', 'rename_file', 'move_file', 'caption_file', 'delete_file', 'update_financial_transaction', 'delete_financial_transaction', 'update_financial_budget', 'delete_financial_budget', 'create_document_job'].includes(name)) {
    // Re-read each turn. Persisted IDs are hints, never fresh authorization.
    const candidates = evidence.filter((e) => e.result.ok === true && readTools.has(e.name))
      .flatMap((e) => rows(e.result).map((row) => ({ row, tool: e.name })));
    if (name === 'create_document_job') {
      const ids = Array.isArray(args.input_ids) ? args.input_ids : [];
      return ids.length > 0 && ids.every((id) => candidates.some(({ row, tool }) => tool === 'search_files' && row.id === id));
    }
    const target = candidates.find(({ row }) => row.id === args.id);
    if (!target) return false;
    const entity = ['search_financial_transactions', 'search_financial_transactions_by_time'].includes(target.tool) ? 'finance' : target.tool === 'list_financial_budgets' ? 'budget' : target.tool === 'search_memory' ? 'memory' : target.tool === 'search_files' ? 'file' : target.row.kind;
    // "bukan pengingat, itu tugas aja": update_item may change the item's kind,
    // and the router may name either the old or the new kind for that update.
    const kindChange = name === 'update_item' && typeof args.kind === 'string' && args.kind !== entity &&
      ['reminder', 'task', 'event'].includes(String(entity)) && ['reminder', 'task', 'event'].includes(args.kind);
    const entities = kindChange ? [entity, args.kind as string] : [entity];
    if (!intent.actions.some((a) => entities.includes(a.entity) && toolsForAction(a).includes(name))) return false;
    const targetOperation = {
      update_item: 'update',
      delete_item: 'delete',
      complete_item: 'complete',
      snooze_item: 'snooze',
      update_memory: 'update',
      delete_memory: 'delete',
      rename_file: 'update',
      move_file: 'update',
      caption_file: 'update',
      delete_file: 'delete',
      update_financial_transaction: 'update',
      delete_financial_transaction: 'delete',
      update_financial_budget: 'update',
      delete_financial_budget: 'delete',
    }[name];
    if (targetOperation) {
      if (args.kind && args.kind !== entity && !kindChange) return false;
      const requested = intent.actions.filter((a) =>
        entities.includes(a.entity) && a.operation === targetOperation && a.explicitMutation).length;
      const completed = evidence.filter((entry) => entry.name === name &&
        entry.result.ok === true && candidates.some(({ row, tool }) =>
          row.id === entry.args.id && (tool === 'search_memory'
            ? entity === 'memory'
            : ['search_financial_transactions', 'search_financial_transactions_by_time'].includes(tool)
              ? entity === 'finance'
              : tool === 'list_financial_budgets'
                ? entity === 'budget'
              : tool === 'search_files'
                ? entity === 'file'
              : row.kind === entity)));
      if (completed.some((entry) => entry.args.id === args.id) || completed.length >= requested) return false;
    }
  }
  return true;
}

export function stateFromEvidence(intent: Intent, evidence: ToolEvidence[], text: string, now: Date): ConversationState {
  const waitsForEventConflict = evidence.some((entry) =>
    entry.name === 'create_item' &&
    entry.result.code === 'event_conflict_confirmation_required');
  const waitsForClarification = intent.needsClarification || intent.scope === 'unclear';
  const financialWrites = evidence.filter((entry) => entry.result.ok === true &&
    ['create_financial_transaction', 'create_financial_transactions', 'update_financial_transaction'].includes(entry.name))
    .flatMap((entry) => entry.name === 'create_financial_transactions' ? rows(entry.result) : [entry.result]);
  const recentTransactions = financialWrites.length <= 20 && financialWrites.every((row) =>
    typeof row.id === 'string' && typeof row.occurredAt === 'string' && typeof row.title === 'string')
    ? financialWrites.map((row) => ({ id: row.id as string, title: row.title as string, occurredAt: row.occurredAt as string }))
    : [];
  const recentTransaction = recentTransactions.length === 1 ? recentTransactions[0] : undefined;
  return {
    version: 1, at: now.toISOString(), actions: intent.actions,
    pendingQuestion: text.trim() && (waitsForClarification || text.includes('?'))
      ? text
      : null,
    ...(waitsForEventConflict
      ? { pendingConfirmation: { type: 'event_conflict' as const, tool: 'create_item' as const } }
      : {}),
    successfulMutations: successfulMutations(evidence),
    ...(recentTransaction ? { recentTransaction } : {}),
    ...(recentTransactions.length > 1 ? { recentTransactions } : {}),
    results: evidence.filter((e) => e.result.ok === true && readTools.has(e.name)).slice(-8).map((e) => ({
      tool: e.name,
      ids: rows(e.result).flatMap((row) => typeof row.id === 'string' ? [row.id] : []).slice(0, 100),
      total: typeof e.result.total === 'number' ? e.result.total : typeof e.result.scheduled_total === 'number' ? e.result.scheduled_total : null,
      nextOffset: typeof e.result.next_offset === 'number' ? e.result.next_offset : typeof e.result.scheduled_next_offset === 'number' ? e.result.scheduled_next_offset : null,
    })),
  };
}

const normalise = (value: string) => value.normalize('NFKD').replace(/\p{M}/gu, '').toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const changesOf = (evidence: ToolEvidence[]) =>
  evidence.filter((e) => e.result.ok === true && e.result.deduplicated !== true &&
    !readTools.has(e.name) && e.name !== 'download_file');

export function successfulMutations(evidence: ToolEvidence[]): string[] {
  return changesOf(evidence).map((entry) => entry.name);
}

/** Confirm the amount and context returned by storage, not the model's guess. */
export function financialCreateReceipt(evidence: ToolEvidence[], english: boolean, timezone: string, persona: ReplyPersona = 'ramah'): string | undefined {
  const created = evidence.filter((entry) => entry.result.ok === true &&
    ['create_financial_transaction', 'create_financial_transactions'].includes(entry.name))
    .flatMap((entry) => entry.name === 'create_financial_transactions'
      ? rows(entry.result)
      : [entry.result]);
  if (!created.length || evidence.some((entry) => entry.result.ok !== true)) return undefined;
  const currency = new Intl.NumberFormat(english ? 'en-US' : 'id-ID');
  const lines = created.map((row) => {
    const amount = Number(row.amountIdr);
    if (!Number.isSafeInteger(amount) || amount < 1) return undefined;
    const kind = row.type === 'income' ? (english ? 'Income' : 'Pemasukan') : (english ? 'Expense' : 'Pengeluaran');
    // The description is what the user said they paid for; merchant is often a
    // model guess ("BCA Payment") and stays secondary.
    const subject = [row.description, row.merchant, row.category].find((value) => typeof value === 'string' && value.trim()) as string | undefined;
    const when = typeof row.occurredAt === 'string' && Number.isFinite(Date.parse(row.occurredAt))
      ? new Date(row.occurredAt).toLocaleString(english ? 'en-US' : 'id-ID', {
          timeZone: timezone, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
        })
      : undefined;
    return responseCard(
      responseHeading(`${kind} ${english ? 'recorded' : 'tercatat'}`, row.type === 'income' ? '💰' : '💸', persona),
      subject,
      [
        responseField(english ? 'Amount' : 'Nominal', `Rp${currency.format(amount)}`, '💵', persona),
        when ? responseField(english ? 'When' : 'Waktu', when, '🕒', persona) : undefined,
        typeof row.category === 'string' && row.category.trim() && row.category !== 'lainnya'
          ? responseField(english ? 'Category' : 'Kategori', `${row.category[0]!.toLocaleUpperCase('id-ID')}${row.category.slice(1)}`, '🏷️', persona) : undefined,
        typeof row.paymentSource === 'string' ? responseField(english ? 'Paid with' : 'Sumber', row.paymentSource, '💳', persona) : undefined,
      ].filter((line): line is string => !!line),
    );
  });
  if (lines.some((line) => !line)) return undefined;
  return lines.join('\n\n');
}

export function financialUpdateReceipt(evidence: ToolEvidence[], english: boolean, timezone: string, persona: ReplyPersona = 'ramah'): string | undefined {
  const updated = evidence.filter((entry) => entry.name === 'update_financial_transaction' && entry.result.ok === true);
  if (!updated.length || evidence.some((entry) => entry.result.ok !== true)) return undefined;
  const lines = updated.map(({ result }) => {
    if (typeof result.title !== 'string' || typeof result.occurredAt !== 'string' ||
      !Number.isFinite(Date.parse(result.occurredAt))) return undefined;
    const amount = Number(result.amountIdr);
    const value = Number.isSafeInteger(amount) && amount > 0
      ? `Rp${new Intl.NumberFormat(english ? 'en-US' : 'id-ID').format(amount)}` : '';
    const when = new Date(result.occurredAt).toLocaleString(english ? 'en-US' : 'id-ID', {
      timeZone: timezone, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false,
    });
    return responseCard(responseHeading(english ? 'Transaction updated' : 'Transaksi diperbarui', '💸', persona),
      result.title, [
        value ? responseField(english ? 'Amount' : 'Nominal', value, '💵', persona) : undefined,
        responseField(english ? 'When' : 'Waktu', when, '🕒', persona),
      ].filter((line): line is string => !!line));
  });
  return lines.some((line) => !line) ? undefined : lines.join('\n\n');
}

export function financialBudgetReceipt(evidence: ToolEvidence[], english: boolean, persona: ReplyPersona = 'ramah'): string | undefined {
  const changed = evidence.filter((entry) => entry.result.ok === true &&
    ['create_financial_budget', 'update_financial_budget'].includes(entry.name));
  if (!changed.length || evidence.some((entry) => entry.result.ok !== true)) return undefined;
  const lines = changed.map(({ name, result }) => {
    const amount = Number(result.limitIdr);
    if (!Number.isSafeInteger(amount) || amount < 1 ||
      !['daily', 'weekly', 'monthly'].includes(String(result.cadence))) return undefined;
    const category = typeof result.category === 'string' && result.category.trim()
      ? result.category.trim() : english ? 'all expenses' : 'semua pengeluaran';
    const cadence = english
      ? ({ daily: 'day', weekly: 'week', monthly: 'month' } as Record<string, string>)[String(result.cadence)]
      : ({ daily: 'hari', weekly: 'minggu', monthly: 'bulan' } as Record<string, string>)[String(result.cadence)];
    const limit = `Rp${new Intl.NumberFormat(english ? 'en-US' : 'id-ID').format(amount)}`;
    return responseCard(responseHeading(english
      ? `Budget ${name === 'create_financial_budget' ? 'created' : 'updated'}`
      : `Budget ${name === 'create_financial_budget' ? 'tercatat' : 'diperbarui'}`, '🎯', persona),
    category, [responseField(english ? 'Limit' : 'Batas', `${limit} per ${cadence}`, '💵', persona)]);
  });
  return lines.some((line) => !line) ? undefined : lines.join('\n\n');
}

/** Prefer the stored item over model prose for a single successful creation. */
const clockOf = (iso: string, timezone: string, english: boolean): string =>
  new Date(iso).toLocaleTimeString(english ? 'en-US' : 'id-ID', { timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false })
    .replace(':', '.');

/** "Besok, Kamis 23 Okt · 15.00–16.00" in the user's zone; the year only when it differs. */
export function compactWhen(due: Date, ends: Date | undefined, allDay: boolean, timezone: string, now: Date): string {
  const dayKey = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: timezone });
  const days = Math.round((Date.parse(dayKey(due)) - Date.parse(dayKey(now))) / 86_400_000);
  const weekday = due.toLocaleDateString('id-ID', { timeZone: timezone, weekday: 'long' });
  const date = due.toLocaleDateString('id-ID', { timeZone: timezone, day: 'numeric', month: 'short' }).replace(/\.$/u, '');
  const year = due.toLocaleDateString('id-ID', { timeZone: timezone, year: 'numeric' });
  const sameYear = year === now.toLocaleDateString('id-ID', { timeZone: timezone, year: 'numeric' });
  const relative = days === 0 ? 'Hari ini' : days === 1 ? 'Besok' : days === 2 ? 'Lusa' : undefined;
  const day = `${relative ? `${relative}, ${weekday}` : `${weekday},`} ${date}${sameYear ? '' : ` ${year}`}`;
  if (allDay) return `${day} · seharian`;
  const start = clockOf(due.toISOString(), timezone, false);
  if (!ends) return `${day} · ${start}`;
  const end = clockOf(ends.toISOString(), timezone, false);
  return dayKey(ends) === dayKey(due) ? `${day} · ${start}–${end}` : `${day} · ${start} – ${compactWhen(ends, undefined, false, timezone, now)}`;
}

export function itemCreateReceipt(
  evidence: ToolEvidence[], english: boolean, timezone: string, persona: ReplyPersona = 'ramah', now = new Date(),
): string | undefined {
  const writes = evidence.filter((entry) => entry.result.ok === true && !readTools.has(entry.name));
  if (writes.length !== 1 || writes[0]?.name !== 'create_item' ||
    evidence.some((entry) => entry.result.ok !== true)) return undefined;
  const row = writes[0].result;
  const kind = row.kind;
  const title = typeof row.title === 'string' ? row.title.trim() : '';
  if (!['reminder', 'task', 'event'].includes(String(kind)) || !title) return undefined;
  const labels = english
    ? { reminder: 'Reminder set', task: 'Task saved', event: 'Event scheduled' }
    : { reminder: 'Pengingat terpasang', task: 'Tugas tersimpan', event: 'Acara terjadwal' };
  const icon = kind === 'reminder' ? '⏰' : kind === 'event' ? '📅' : '📌';
  const fields: string[] = [];
  const due = typeof row.due_at === 'string' && Number.isFinite(Date.parse(row.due_at)) ? new Date(row.due_at) : undefined;
  const ends = typeof row.ends_at === 'string' && Number.isFinite(Date.parse(row.ends_at)) ? new Date(row.ends_at) : undefined;
  if (english) {
    const when = due?.toLocaleString('en-US', {
      timeZone: timezone, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
      hour: '2-digit', minute: '2-digit', hour12: false,
    });
    if (when) fields.push(responseField('When', when, '🗓️', persona));
    if (kind === 'event' && ends) fields.push(responseField('Ends', ends.toLocaleTimeString('en-US', {
      timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false,
    }), '🕓', persona));
  } else if (due) {
    // Catalog §3.1–3.3 target (gap G5): "Besok, Kamis 23 Okt · 15.00–16.00".
    const when = compactWhen(due, kind === 'event' ? ends : undefined, row.all_day === true, timezone, now);
    fields.push(kind === 'task'
      ? responseField('Tenggat', when, '🗓️', persona)
      : `${persona === 'ringkas' ? '' : '🗓️ '}${when}`);
  }
  if (typeof row.recurrence === 'string' && row.recurrence) fields.push(responseField(english ? 'Repeats' : 'Berulang',
    recurrenceText(row.recurrence, typeof row.recurrence_until === 'string' ? row.recurrence_until : null, english, timezone), '🔁', persona));
  // A task without a deadline still says where it stands (and keeps the card's
  // second visual cue, F-06).
  if (kind === 'task' && !due) fields.push(responseField('Status', english ? 'Not started' : 'Belum dimulai', '📋', persona));
  const priorities: Record<number, string> = english
    ? { 1: 'Urgent', 2: 'High', 3: 'Normal', 4: 'Low' }
    : { 1: 'Mendesak', 2: 'Tinggi', 3: 'Normal', 4: 'Rendah' };
  if (kind === 'task' && typeof row.priority === 'number' && priorities[row.priority] && row.priority !== 3)
    fields.push(responseField(english ? 'Priority' : 'Prioritas', priorities[row.priority]!, '⚡', persona));
  const tags = Array.isArray(row.tags) ? row.tags.filter((t): t is string => typeof t === 'string' && !!t.trim()) : [];
  if (tags.length) fields.push(responseField('Tag', tags.join(', '), '🏷️', persona));
  if (typeof row.lead_minutes === 'number' && row.lead_minutes > 0) fields.push(responseField(english ? 'Heads-up' : 'Diingatkan', `${row.lead_minutes} ${english ? 'minutes early' : 'menit sebelumnya'}`, '🔔', persona));
  // Links go on a line of their own (F-07); the rest of the body stays a field.
  const body = typeof row.body === 'string' ? row.body.trim() : '';
  const links = body.match(/https?:\/\/\S+/gu) ?? [];
  const bodyText = links.reduce((text, link) => text.replace(link, ''), body)
    .replace(/\b(?:link|url|tautan)\s*:?\s*$/iu, '').replace(/[\s,;:–-]+$/u, '').trim();
  // "Lokasi: Zoom" becomes its own 📍 line; anything else stays a detail.
  const location = /^(?:lokasi|location|tempat)\s*:\s*(.+)$/imu.exec(bodyText);
  const detail = location ? bodyText.replace(location[0], '').replace(/^[\s,;.–-]+|[\s,;.–-]+$/gu, '').trim() : bodyText;
  if (location) fields.push(`${persona === 'ringkas' ? '' : '📍 '}${location[1]!.trim()}`);
  if (detail) fields.push(responseField(english ? 'Details' : 'Detail', detail, '📝', persona));
  if (links.length) fields.push(`${persona === 'ringkas' ? '' : '🔗 '}${english ? 'Link' : 'Tautan'}`, ...links);
  // F-13 / gap G4: one insight line, only from stored data.
  const conflicts = Array.isArray(row.conflicts) ? row.conflicts as Record<string, unknown>[] : [];
  const clash = conflicts.find((c) => typeof c.title === 'string');
  const footer: string[] = [];
  if (clash) {
    const start = typeof clash.due_at === 'string' ? clockOf(clash.due_at, timezone, english) : '';
    const more = conflicts.length > 1 ? (english ? ` and ${conflicts.length - 1} more` : ` dan ${conflicts.length - 1} lainnya`) : '';
    footer.push(`${persona === 'ringkas' ? '' : '💡 '}${english ? 'Overlaps' : 'Bentrok dengan'} “${String(clash.title)}”${start ? ` (${start})` : ''}${more}.`);
  }
  const card = responseCard(responseHeading(labels[kind as keyof typeof labels], icon, persona), title, fields);
  return footer.length ? `${card}\n\n${footer.join('\n')}` : card;
}

export function memoryMutationReceipt(
  evidence: ToolEvidence[], english: boolean, persona: ReplyPersona = 'ramah',
): string | undefined {
  const writes = evidence.filter((entry) => entry.result.ok === true && !readTools.has(entry.name));
  if (writes.length !== 1 || evidence.some((entry) => entry.result.ok !== true)) return undefined;
  const entry = writes[0]!;
  if (!['save_memory', 'update_memory', 'delete_memory'].includes(entry.name)) return undefined;
  // A deleted fact has no title in the result; the search row that found it
  // still has its summary or the label at the start of its content.
  const found = evidence.filter((e) => e.result.ok === true && readTools.has(e.name))
    .flatMap((e) => rows(e.result)).find((row) => row.id === entry.args.id);
  const foundContent = typeof found?.content === 'string' ? found.content : '';
  const title = [entry.result.title, found?.summary, found?.title,
    foundContent.includes(':') ? foundContent.slice(0, foundContent.indexOf(':')) : undefined]
    .find((value): value is string => typeof value === 'string' && !!value.trim())?.trim() ?? '';
  if (!title) return undefined;
  const label = entry.name === 'save_memory' ? (english ? 'Note saved' : 'Catatan tersimpan')
    : entry.name === 'update_memory' ? (english ? 'Note updated' : 'Catatan diperbarui')
      : (english ? 'Note deleted' : 'Catatan dihapus');
  const content = typeof entry.result.content === 'string' ? maskLongNumbers(entry.result.content.trim()) : '';
  if (entry.name !== 'delete_memory' && !content) return undefined;
  return responseCard(responseHeading(label, entry.name === 'delete_memory' ? '🗑️' : '📝', persona), title,
    content && entry.name !== 'delete_memory'
      ? [responseField(english ? 'Content' : 'Isi', content, '📄', persona)] : []);
}

/** Reject explicit success claims when this turn has no successful write. */
export function unverifiedSuccess(text: string, evidence: ToolEvidence[]): boolean {
  if (changesOf(evidence).length) return false;
  return text.split(/[.!?\n]+|\b(?:tapi|tetapi|namun|but|however)\b/i).some((sentence) => {
    if (/\b(?:belum|tidak|nggak|gak|gagal|not|never|couldn't|haven't|hasn't|wasn't|was not)\b/i.test(sentence)) return false;
    return /\b(?:sudah|udah|telah|berhasil)\s+(?:(?:aku|saya|gue|kamu|anda|lo)\s+)?(?:di|ter|ku)?(?:simpan|catat|buat|bikin|pasang|jadwalkan|ubah|hapus|selesai|tunda)\w*\b/i.test(sentence)
      || /^\s*(?:(?:siap|oke|baik)[,\s]+)?(?:aku|saya|gue)\s+(?:simpan|catat|buat|bikin|pasang|jadwalkan|ubah|ganti|hapus|selesaikan|tunda)\w*\b/i.test(sentence)
      || /^\s*(?:(?:siap|oke|baik)[,\s]+)?(?:beres|done|all set)\s*$/i.test(sentence)
      || /\b(?:i(?:'ve| have)?\s+(?:successfully\s+)?(?:saved|created|scheduled|updated|deleted|removed|completed)|(?:has been|have been|was|is)\s+(?:saved|created|scheduled|updated|deleted|removed|completed))\b/i.test(sentence);
  });
}

/**
 * Ingestion stores an attachment before the agent receives its labelled
 * contents. A reply such as "File sudah tersimpan" therefore describes a
 * verified earlier step, not a mutation the agent is pretending to perform.
 * Remove only those attachment-specific sentences; any unrelated claim that
 * an item was saved remains subject to the normal write-evidence check.
 */
function withoutAttachmentStorageAcknowledgement(text: string): string {
  return text
    .split(/(?<=[.!?])|\n/gu)
    .filter((sentence) => {
      const attachment = /\b(?:file|berkas|foto|gambar|dokumen|pdf|lampiran|attachment|photo|image|document)\b/i.test(
        sentence,
      );
      const stored = /\b(?:sudah|telah|udah|has been|was|is)\b[\s\S]{0,40}\b(?:di|ter)?simpan\w*\b|\b(?:saved|stored|uploaded)\b/i.test(
        sentence,
      );

      return !(attachment && stored);
    })
    .join(' ');
}
const titleOf = (e: ToolEvidence, evidence: ToolEvidence[]): string | undefined => {
  const title = e.result.title ?? e.result.filename ?? evidence.filter((s) => s.result.ok === true).flatMap((s) => rows(s.result)).find((row) => row.id === e.args.id)?.title;
  return typeof title === 'string' && title.trim() ? title.trim() : undefined;
};

/**
 * Account, card, and ID numbers are stored in full but never echoed back in a
 * confirmation: chat history is visible to anyone holding the phone.
 */
export const maskLongNumbers = (text: string): string =>
  text.replace(/\b\d{8,}\b/gu, (digits) => `••••${digits.slice(-4)}`);

const memoryValueOf = (entry: ToolEvidence): string | undefined => {
  const content = typeof entry.result.content === 'string'
    ? entry.result.content.trim()
    : '';
  if (!content) return undefined;
  const separator = content.indexOf(':');
  const value = separator >= 0 ? content.slice(separator + 1).trim() : content;
  return maskLongNumbers(value || content);
};

/**
 * What this turn actually did, for the model to write its reply from. Shown
 * after every tool round so the persona reply is composed from facts rather
 * than corrected afterwards.
 */
export function outcomeLedger(evidence: ToolEvidence[]): string {
  const failures = evidence.filter((e) => e.result.ok !== true)
    .map((e) => ({ action: e.name, reason: e.result.reason ?? e.result.code }));
  return JSON.stringify({
    changed: changesOf(evidence).map((e) => ({ action: e.name, title: titleOf(e, evidence), kind: e.result.kind,
      status: e.result.status, completed_at: e.result.completed_at, due_at: e.result.due_at,
      priority: e.result.priority, tags: e.result.tags,
      recurrence: e.result.recurrence, lead_minutes: e.result.lead_minutes,
      content: ['save_memory', 'update_memory'].includes(e.name)
        ? e.result.content
        : undefined })),
    ...(failures.length ? { not_done: failures } : {}),
    found: evidence.filter((e) => e.result.ok === true && readTools.has(e.name)).map((e) => ({ action: e.name, count: rows(e.result).length,
      total: e.result.total ?? e.result.scheduled_total })),
  });
}

/**
 * Language-agnostic checks that a persona reply matches the evidence. Wording
 * is the model's; names of what changed and of what was listed are not.
 */
export function replyIssues(
  intent: Intent,
  evidence: ToolEvidence[],
  text: string,
  requestText = '',
  timezone = 'Asia/Jakarta',
): string[] {
  if (!text.trim()) return ['The reply is empty.'];
  const said = normalise(text);
  const mutationRequested = intent.actions.some((action) =>
    isMutation(action.operation),
  );
  const mutationCompleted = changesOf(evidence).length > 0;
  const issues = changesOf(evidence).flatMap((e) => {
    const title = titleOf(e, evidence);
    const found: string[] = title && !said.includes(normalise(title))
      ? [`It does not name “${title}”, which ${e.name} actually changed.`]
      : [];
    if (e.name === 'create_item') {
      const kindWords: Record<string, string[]> = {
        reminder: ['pengingat', 'reminder'], task: ['tugas', 'task'],
        event: ['acara', 'event'],
      };
      const expected = kindWords[String(e.result.kind)] ?? [];
      if (expected.length && !expected.some((word) => said.includes(normalise(word)))) {
        found.push(`It does not say that “${title ?? 'the item'}” was saved as a ${String(e.result.kind)}.`);
      }
      if (/tidak ada (?:item|pengingat|reminder) yang belum selesai|no unfinished (?:item|reminder)/i.test(text)) {
        found.push('It contradicts the item that was just created by saying no unfinished item exists.');
      }
    }
    if (e.name === 'update_item' && typeof e.result.status === 'string') {
      const statusWords: Record<string, string[]> = {
        active: ['belummulai', 'belumdimulai', 'todo', 'aktif', 'notstarted', 'active'],
        in_progress: ['dikerjakan', 'sedangdikerjakan', 'inprogress'],
      };
      const expected = typeof e.args.status === 'string' ? statusWords[e.result.status] ?? [] : [];
      if (expected.length && !expected.some((word) => said.includes(word))) {
        found.push(`It does not say that “${title ?? 'the task'}” now has status ${e.result.status}.`);
      }
    }
    if (e.name === 'update_item') {
      const localClock = (value: unknown): string | undefined =>
        typeof value === 'string' && Number.isFinite(Date.parse(value))
          ? new Date(value).toLocaleTimeString('id-ID', {
              timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false,
            })
          : undefined;
      const endClock = typeof e.args.ends_at === 'string' ? localClock(e.result.ends_at) : undefined;
      if (endClock && !said.includes(normalise(endClock))) {
        found.push(`It omits the new end time ${endClock} for “${title ?? 'the event'}”.`);
      }
      const startClock = typeof e.args.due_at === 'string' && e.args.due_at !== 'none'
        ? localClock(e.result.due_at)
        : undefined;
      if (startClock && !said.includes(normalise(startClock))) {
        found.push(`It omits the new start time ${startClock} for “${title ?? 'the item'}”.`);
      }
      if (typeof e.args.body === 'string' && e.result.body === e.args.body) {
        const body = e.args.body.trim();
        const separator = body.indexOf(':');
        const value = separator >= 0 ? body.slice(separator + 1).trim() : body;
        if (value && !said.includes(normalise(value))) {
          found.push(`It omits the updated detail “${value}” for “${title ?? 'the item'}”.`);
        }
      }
    }
    if (['save_memory', 'update_memory'].includes(e.name) && e.result.kind === 'fact') {
      const value = memoryValueOf(e);
      if (value && !said.includes(normalise(value))) {
        found.push(`It omits the stored memory value “${value}” for “${title ?? 'the fact'}”.`);
      }
      const confirmsUpdate = ['ubah', 'perbarui', 'simpan', 'koreksi', 'updated', 'changed', 'saved', 'corrected']
        .some((word) => said.includes(normalise(word)));
      if (!confirmsUpdate) {
        found.push(`It does not confirm that “${title ?? 'the fact'}” was ${e.name === 'save_memory' ? 'saved' : 'updated'}.`);
      }
    }
    return found;
  });
  // A missing write is an outcome, not necessarily a bad reply. Let the
  // assistant ask for missing details or explain the failure; success claims
  // remain invalid even if a question or failure explanation follows them.
  const explainsUnfinished = /\b(?:belum|gagal|tidak berhasil|nggak berhasil|gak berhasil|could not|couldn't|unable|failed|not saved|nothing (?:was|has been) (?:saved|changed)|no changes)\b/i.test(text);
  if (mutationRequested && !mutationCompleted &&
      ((!text.includes('?') && !explainsUnfinished) || unverifiedSuccess(text, evidence))) {
    issues.push(
      'No requested change completed in this turn. Do not claim or imply that anything was changed.',
    );
  }
  const captionlessAttachmentRead = intent.actions.length === 1 &&
    intent.actions[0]?.entity === 'file' &&
    intent.actions[0].operation === 'read' &&
    !intent.actions[0].explicitMutation &&
    /<isi-lampiran\b/u.test(requestText) &&
    requestText.replace(/<isi-lampiran\b[^>]*>[\s\S]*?<\/isi-lampiran>/gu, '').trim() === '';
  const checkedText = captionlessAttachmentRead
    ? withoutAttachmentStorageAcknowledgement(text)
    : text;
  if (unverifiedSuccess(checkedText, evidence)) issues.push('It claims a completed change, but no successful write was recorded in this turn. Do not claim success; ask for the missing details or explain that nothing was saved.');
  const listing = intent.readMode === 'list' && !intent.actions.some((a) => isMutation(a.operation)) &&
    intent.actions.every((a) => ['reminder', 'task', 'event', 'agenda'].includes(a.entity) && a.operation === 'read');
  const foundItems = [...new Map(evidence.filter((e) => e.result.ok === true && ['search_items', 'get_agenda'].includes(e.name))
    .flatMap((e) => rows(e.result)).map((row) => [row.id, row])).values()];
  if (listing) {
    const expected = foundItems.slice(0, intent.allResults ? foundItems.length : intent.requestedLimit ?? 7);
    const missing = expected.flatMap((row) => typeof row.title === 'string' && !said.includes(normalise(row.title)) ? [row.title] : []);
    if (missing.length) issues.push(`It leaves out found items: ${missing.map((t) => `“${t}”`).join(', ')}.`);
  }
  if (/\b(?:link|tautan|url)(?:nya)?\b/i.test(requestText)) {
    const urls = foundItems.flatMap((row) => typeof row.body === 'string' ? (row.body.match(/https?:\/\/[^\s<>]+/gi) ?? []) : []);
    if (urls.some((url) => !text.includes(url))) issues.push('It omits the stored URL the user asked for.');
  }
  return issues;
}

/**
 * Last resort only, when the persona reply could not be verified even after a
 * rewrite. Mutation receipts are built from actual outcomes, not generated success claims.
 */
export function groundedReply(
  intent: Intent,
  evidence: ToolEvidence[],
  proposed: string,
  english: boolean,
  timezone = 'Asia/Jakarta',
  persona: 'ringkas' | 'ramah' | 'tegas' = 'ramah',
): string {
  const storageFailure = evidence.find((entry) =>
    entry.name === 'create_document_job' && entry.result.code === 'storage_full');
  if (storageFailure) {
    return english
      ? 'There is not enough storage for the result. Delete files you no longer need first, then try again.'
      : persona === 'ringkas'
        ? 'Penyimpanan Anda tidak cukup untuk hasilnya. Hapus file yang tidak diperlukan, lalu akan saya coba kembali.'
        : persona === 'tegas'
          ? 'Penyimpanan lo nggak cukup buat hasilnya. Bersihin file yang udah nggak kepakai, terus gas lagi.'
          : 'Penyimpanan kamu nggak cukup buat hasilnya. Hapus file yang sudah nggak dipakai, lalu coba lagi.';
  }
  const successful = evidence.filter((e) => e.result.ok === true);
  const changes = successful.filter((e) => !readTools.has(e.name) && e.name !== 'download_file');
  const failed = evidence.some((e) => e.result.ok !== true);
  const mutationRequested = intent.actions.some((a) => isMutation(a.operation));
  if (changes.length) {
    // Delete/complete results can omit kind or due_at; the search row that
    // located the item still knows them.
    const foundRow = (e: ToolEvidence) => successful.flatMap((s) => rows(s.result)).find((row) => row.id === e.args.id);
    const fieldOf = (e: ToolEvidence, key: string): unknown => e.result[key] ?? foundRow(e)?.[key];
    const titleOf = (e: ToolEvidence): unknown =>
      e.result.title ?? e.result.filename ?? foundRow(e)?.title;
    // The model's own reply keeps the persona. It is trusted only when every
    // step succeeded and it names every item that actually changed; anything
    // else falls back to a receipt built from tool results.
    const mentions = (text: string, title: unknown) =>
      typeof title !== 'string' || !title.trim() || text.toLocaleLowerCase().includes(title.trim().toLocaleLowerCase());
    if (!failed && proposed.trim() && changes.every((e) => mentions(proposed, titleOf(e))) &&
      replyIssues(intent, evidence, proposed, '', timezone).length === 0) return proposed;

    const kinds: Record<string, string> = english
      ? { reminder: 'reminder', task: 'task', event: 'event', note: 'note', fact: 'note', document: 'document', file: 'file' }
      : { reminder: 'pengingat', task: 'tugas', event: 'acara', note: 'catatan', fact: 'catatan', document: 'dokumen', file: 'file' };
    const aide = !english && persona === 'ringkas';
    const hangout = !english && persona === 'tegas';
    const verbs: Record<string, string> = english
      ? { create_item: 'saved', save_memory: 'saved', update_item: 'updated', update_memory: 'updated', rename_file: 'renamed', move_file: 'moved', delete_item: 'deleted', delete_memory: 'deleted', complete_item: 'marked as done', snooze_item: 'snoozed', update_preferences: 'updated', create_document_job: 'generated' }
      : aide
        ? { create_item: 'sudah saya simpan', save_memory: 'sudah saya simpan', update_item: 'sudah saya ubah', update_memory: 'sudah saya ubah', rename_file: 'sudah saya ubah namanya', move_file: 'sudah saya pindahkan', delete_item: 'sudah saya hapus', delete_memory: 'sudah saya hapus', complete_item: 'sudah saya tandai selesai', snooze_item: 'sudah saya tunda', update_preferences: 'sudah saya perbarui', create_document_job: 'sudah saya buat' }
        : hangout
        ? { create_item: 'udah gue simpan', save_memory: 'udah gue simpan', update_item: 'udah gue ubah', update_memory: 'udah gue ubah', rename_file: 'udah gue ubah namanya', move_file: 'udah gue pindahin', delete_item: 'udah gue hapus', delete_memory: 'udah gue hapus', complete_item: 'udah gue tandai selesai', snooze_item: 'udah gue tunda', update_preferences: 'udah gue perbarui', create_document_job: 'udah gue bikin' }
          : { create_item: 'sudah aku simpan', save_memory: 'sudah aku simpan', update_item: 'sudah aku ubah', update_memory: 'sudah aku ubah', rename_file: 'sudah aku ubah namanya', move_file: 'sudah aku pindahkan', delete_item: 'sudah aku hapus', delete_memory: 'sudah aku hapus', complete_item: 'sudah aku tandai selesai', snooze_item: 'sudah aku tunda', update_preferences: 'sudah aku perbarui', create_document_job: 'sudah aku buat' };
    verbs.caption_file = english ? 'captioned' : aide ? 'sudah saya beri keterangan' : hangout ? 'udah gue kasih keterangan' : 'sudah aku beri keterangan';
    const date = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
      ? new Date(value).toLocaleString(english ? 'en-US' : 'id-ID', { timeZone: timezone, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })
      : undefined;
    const clock = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value))
      ? new Date(value).toLocaleTimeString(english ? 'en-US' : 'id-ID', {
          timeZone: timezone, hour: '2-digit', minute: '2-digit', hour12: false,
        })
      : undefined;
    let lines = changes.map((e) => {
      // Only returned values establish what was stored, never request arguments.
      const title = titleOf(e);
      const kind = kinds[String(fieldOf(e, 'kind'))] ?? (e.name.endsWith('_memory') ? kinds.note : english ? 'item' : 'data');
      const subject = e.name === 'update_preferences'
        ? (english ? 'Your settings' : 'Pengaturanmu')
        : `${english ? 'The' : aide ? 'Baik,' : hangout ? 'Sip,' : 'Oke,'} ${kind}${typeof title === 'string' && title ? ` “${title}”` : ''}`;
      // A snooze moves when it next rings, not the stored due time.
      const when = date(e.name === 'snooze_item' ? e.result.snoozed_until ?? e.result.due_at : e.result.due_at);
      const statusLabels: Record<string, string> = {
        active: english ? 'with status Not Started' : 'dengan status belum mulai',
        in_progress: english ? 'with status In Progress' : 'dengan status sedang dikerjakan',
      };
      const status = e.name === 'update_item' && typeof e.args.status === 'string'
        ? statusLabels[String(e.result.status)]
        : undefined;
      const priorityLabels: Record<number, string> = english
        ? { 1: 'Urgent', 2: 'High', 3: 'Normal', 4: 'Low' }
        : { 1: 'Mendesak', 2: 'Tinggi', 3: 'Normal', 4: 'Rendah' };
      const priority = e.name === 'update_item' && typeof e.result.priority === 'number'
        && typeof e.args.priority === 'number'
        ? (english
            ? `with ${priorityLabels[e.result.priority]} priority`
            : `dengan prioritas ${priorityLabels[e.result.priority]}`)
        : undefined;
      const withoutDeadline = e.name === 'update_item' && e.args.due_at === 'none'
        && e.result.due_at === null
        ? (english ? 'without a deadline' : 'tanpa deadline')
        : undefined;
      const addedTags = e.name === 'update_item' && Array.isArray(e.args.add_tags)
        ? e.args.add_tags.filter((tag): tag is string => typeof tag === 'string'
          && Array.isArray(e.result.tags) && e.result.tags.some((saved) => typeof saved === 'string'
            && saved.toLocaleLowerCase('id-ID') === tag.toLocaleLowerCase('id-ID')))
        : [];
      const removedTags = e.name === 'update_item' && Array.isArray(e.args.remove_tags)
        ? e.args.remove_tags.filter((tag): tag is string => typeof tag === 'string'
          && Array.isArray(e.result.tags) && !e.result.tags.some((saved) => typeof saved === 'string'
            && saved.toLocaleLowerCase('id-ID') === tag.toLocaleLowerCase('id-ID')))
        : [];
      const tagChange = addedTags.length || removedTags.length
        ? [
            addedTags.length && (english ? `with tag ${addedTags.join(', ')}` : `dengan tag ${addedTags.join(', ')}`),
            removedTags.length && (english ? `without tag ${removedTags.join(', ')}` : `tanpa tag ${removedTags.join(', ')}`),
          ].filter(Boolean).join(', ')
        : undefined;
      const changedTime = e.name === 'update_item' &&
        ((typeof e.args.due_at === 'string' && e.args.due_at !== 'none') || typeof e.args.ends_at === 'string' ||
          typeof e.args.new_time === 'string' || (typeof e.args.shift_minutes === 'number' && e.args.shift_minutes !== 0))
        ? [date(e.result.due_at), clock(e.result.ends_at)].filter(Boolean).join('–')
        : undefined;
      const changedBody = e.name === 'update_item' && typeof e.args.body === 'string'
        && e.result.body === e.args.body
        ? (() => {
            const body = e.args.body.trim();
            const separator = body.indexOf(':');
            const label = separator >= 0 ? body.slice(0, separator).trim().toLocaleLowerCase('id-ID') : '';
            const value = separator >= 0 ? body.slice(separator + 1).trim() : body;
            if (label === 'lokasi' || label === 'location') {
              return english ? `at ${value}` : `dengan lokasi ${value}`;
            }
            return english ? `with note “${body}”` : `dengan catatan “${body}”`;
          })()
        : undefined;
      const changedMemoryValue = ['save_memory', 'update_memory'].includes(e.name) && e.result.kind === 'fact'
        ? memoryValueOf(e)
        : undefined;
      if (changedMemoryValue) {
        const storedContent = typeof e.result.content === 'string' ? e.result.content.trim() : '';
        const contentSeparator = storedContent.indexOf(':');
        const contentSubject = contentSeparator > 0 ? storedContent.slice(0, contentSeparator).trim() : '';
        const memorySubject = typeof title === 'string' && title.trim()
          ? title.trim()
          : contentSubject
            ? contentSubject
          : english
            ? 'The saved information'
            : 'Informasi tersimpan';
        const saved = e.name === 'save_memory';
        const memoryVerb = english
          ? saved ? 'has been saved as' : 'has been updated to'
          : aide
            ? saved ? 'sudah saya simpan sebagai' : 'sudah saya ubah menjadi'
            : hangout
              ? saved ? 'udah gue simpan sebagai' : 'udah gue ubah jadi'
              : saved ? 'sudah aku simpan sebagai' : 'sudah aku ubah menjadi';
        return `${memorySubject} ${memoryVerb} ${changedMemoryValue}.`;
      }
      const extras = [
        status,
        priority,
        withoutDeadline,
        tagChange,
        changedTime && (english ? `for ${changedTime}` : `untuk ${changedTime}`),
        changedBody,
        !changedTime && when && ['create_item', 'update_item', 'snooze_item'].includes(e.name)
          && (english ? `for ${when}` : `untuk ${when}`),
        typeof e.result.lead_minutes === 'number' && e.result.lead_minutes > 0
          && (english ? `with a ${e.result.lead_minutes}-minute heads-up` : `dengan pengingat ${e.result.lead_minutes} menit sebelumnya`),
        e.result.recurrence && (english ? 'repeating' : 'berulang'),
      ].filter(Boolean);
      // Deleted and completed items name the time they had, so the user can
      // tell which one changed.
      const formerTime = ['delete_item', 'complete_item'].includes(e.name) ? date(fieldOf(e, 'due_at'))
        : e.name === 'snooze_item' && e.result.snoozed_until ? date(e.result.due_at) : undefined;
      const former = formerTime
        ? ` (${english ? (e.name === 'complete_item' ? 'due' : e.name === 'snooze_item' ? 'originally' : 'was') : (e.name === 'complete_item' ? 'tenggat' : e.name === 'snooze_item' ? 'jadwal awal' : 'jadwal')} ${formerTime})`
        : '';
      return `${subject} ${english ? `has been ${verbs[e.name] ?? 'done'}` : verbs[e.name] ?? 'sudah beres'}${extras.length ? ' ' + extras.join(', ') : ''}${former}.`;
    });
    const duplicateDeletes = new Map<string, { indices: number[]; title: string; kind: string }>();
    changes.forEach((entry, index) => {
      if (entry.name !== 'delete_item') return;
      const title = titleOf(entry);
      if (typeof title !== 'string' || !title.trim()) return;
      const kind = kinds[String(entry.result.kind)] ?? (english ? 'item' : 'data');
      const key = `${String(entry.result.kind)}\u0000${title.toLocaleLowerCase()}`;
      const group = duplicateDeletes.get(key) ?? { indices: [], title, kind };
      group.indices.push(index);
      duplicateDeletes.set(key, group);
    });
    const suppressed = new Set<number>();
    for (const group of duplicateDeletes.values()) {
      if (group.indices.length < 2) continue;
      const [first, ...rest] = group.indices;
      lines[first] = english
        ? `${group.indices.length} ${group.kind}${group.indices.length === 1 ? '' : 's'} named “${group.title}” have been deleted.`
        : aide
          ? `${group.indices.length} ${group.kind} “${group.title}” sudah saya hapus.`
          : hangout
            ? `${group.indices.length} ${group.kind} “${group.title}” udah gue hapus.`
            : `${group.indices.length} ${group.kind} “${group.title}” sudah aku hapus.`;
      rest.forEach((index) => suppressed.add(index));
    }
    lines = lines.filter((_, index) => !suppressed.has(index));
    if (failed) lines.push(english ? 'Some other steps failed, so those changes were not made.' : aide ? 'Ada langkah lain yang gagal, jadi bagian itu belum saya ubah.' : hangout ? 'Tapi ada yang nyangkut, jadi bagian itu belum gue ubah.' : 'Tapi ada langkah lain yang gagal, jadi bagian itu belum aku ubah.');
    const first = changes[0]!;
    const firstKind = fieldOf(first, 'kind');
    const noun = first.name.endsWith('_memory') ? (english ? 'Note' : 'Catatan')
      : ['create_item', 'update_item', 'delete_item', 'complete_item', 'snooze_item'].includes(first.name)
        ? (kinds[String(firstKind)] ?? (english ? 'Item' : 'Item'))
        : first.name.includes('file') ? (english ? 'File' : 'File')
          : (english ? 'Change' : 'Perubahan');
    const action = first.name.startsWith('create_') || first.name === 'save_memory'
      ? (english ? 'saved' : 'tersimpan')
      : first.name.startsWith('delete_')
        ? (english ? 'deleted' : 'dihapus')
        : first.name === 'complete_item'
          ? (english ? 'completed' : 'selesai')
          : first.name === 'snooze_item'
            ? (english ? 'snoozed' : 'ditunda')
            : first.name === 'update_item'
              ? (english ? 'changed' : 'diubah')
              : (english ? 'updated' : 'diperbarui');
    const deleted = first.name.startsWith('delete_');
    const icon = deleted ? '🗑️'
      : first.name === 'complete_item' ? '✅'
        : first.name === 'update_item' ? '✏️'
        : first.name.endsWith('_memory') ? '📝'
          : firstKind === 'reminder' ? '⏰'
            : firstKind === 'event' ? '📅'
              : firstKind === 'task' ? '📌' : '📎';
    const heading = responseHeading(`${noun[0]?.toLocaleUpperCase('id-ID')}${noun.slice(1)} ${action}`, icon, persona);
    // A deletion is bad news for the item: one 🗑️ on the heading, nothing else.
    return [heading, '', ...lines.map((line) => persona === 'ringkas' || deleted ? line : `📄 ${line}`)].join('\n');
  }
  if (failed) return english ? 'I could not complete that request. No changes were confirmed.' : persona === 'ringkas' ? 'Permintaan itu belum berhasil. Belum ada perubahan yang saya konfirmasi.' : persona === 'tegas' ? 'Waduh, yang tadi belum berhasil gue beresin. Belum ada yang berubah.' : 'Yang tadi belum berhasil aku bereskan. Belum ada yang berubah.';
  if (mutationRequested) return english ? 'No changes have been saved. Please specify the details or the item you mean.' : persona === 'ringkas' ? 'Belum ada perubahan yang saya simpan. Mohon pastikan detail atau item yang dimaksud.' : persona === 'tegas' ? 'Belum ada yang gue ubah. Kasih detail atau item yang lo maksud dulu.' : 'Belum ada yang aku ubah. Kasih detail atau item yang kamu maksud dulu.';
  const needsRead = intent.actions.some((a) => ['read', 'download'].includes(a.operation));
  if (needsRead && !successful.length) return english ? 'I have not been able to check your data yet. Please try again.' : persona === 'ringkas' ? 'Data Anda belum berhasil saya periksa. Silakan coba lagi.' : persona === 'tegas' ? 'Datanya belum berhasil gue cek. Coba lempar lagi.' : 'Datanya belum berhasil aku periksa. Coba lagi, ya.';
  const lists = successful.filter((e) => ['search_items', 'get_agenda'].includes(e.name));
  if (intent.readMode === 'detail' && lists.length && !mutationRequested) {
    return english
      ? 'I could not verify that detail. Which item do you mean?'
      : persona === 'ringkas'
        ? 'Detail itu belum bisa saya pastikan. Item mana yang Anda maksud?'
        : persona === 'tegas'
          ? 'Detailnya belum bisa gue pastiin. Yang lo maksud item yang mana?'
          : 'Detailnya belum bisa aku pastikan. Yang kamu maksud item yang mana?';
  }
  if (lists.length && intent.readMode === 'list' && !mutationRequested && intent.actions.every((a) => ['reminder', 'task', 'event', 'agenda', 'file'].includes(a.entity) && a.operation === 'read')) {
    const found = [...new Map(lists.flatMap((e) => rows(e.result)).map((row) => [row.id, row])).values()];
    const reportedTotal = Math.max(found.length, ...lists.map((e) => Number(e.result.total ?? e.result.scheduled_total ?? 0)));
    const selected = found.slice(0, intent.allResults ? found.length : intent.requestedLimit ?? 7);
    const lines = selected.map((row, index) => {
      const when = typeof row.due_at === 'string' ? new Date(row.due_at).toLocaleString(english ? 'en-US' : 'id-ID', { timeZone: timezone, dateStyle: 'medium', timeStyle: 'short' }) : '';
      const states: Record<string, string> = english
        ? { terjadwal_belum_dikirim: 'scheduled', sudah_dikirim_belum_diselesaikan: 'sent, unfinished', ditunda: 'snoozed', selesai: 'done', belum_dimulai: 'not started', dikerjakan: 'in progress' }
        : { terjadwal_belum_dikirim: 'terjadwal', sudah_dikirim_belum_diselesaikan: 'sudah dikirim, belum selesai', ditunda: 'ditunda', selesai: 'selesai', belum_dimulai: 'belum dimulai', dikerjakan: 'dikerjakan' };
      return `${index + 1}. ` + [row.title, when, states[String(row.display_state)],
        typeof row.lead_minutes === 'number' ? `${row.lead_minutes} ${english ? 'minutes before' : 'menit sebelumnya'}` : null,
        typeof row.body === 'string' && row.body.trim() ? row.body.trim() : null].filter(Boolean).join(' — ');
    });
    const last = lists.at(-1)!.result;
    const more = reportedTotal > selected.length || last.scheduled_next_offset != null || last.task_next_offset != null || last.next_offset != null;
    const heading = english
      ? `Showing ${selected.length} of ${reportedTotal} matching items.`
      : persona === 'tegas'
        ? selected.length === 1 && reportedTotal === 1
          ? 'Nah, ketemu.'
          : `Nah, ketemu ${selected.length}${reportedTotal > selected.length ? ` dari ${reportedTotal}` : ''} yang cocok.`
        : persona === 'ramah'
          ? selected.length === 1 && reportedTotal === 1
            ? 'Ketemu satu yang cocok.'
            : `Ketemu ${selected.length}${reportedTotal > selected.length ? ` dari ${reportedTotal}` : ''} yang cocok.`
          : `Menampilkan ${selected.length} dari ${reportedTotal} data yang cocok.`;
    const listKinds = new Set(intent.actions.map((a) => a.entity));
    const icon = listKinds.size !== 1 ? '📋'
      : listKinds.has('reminder') ? '⏰'
        : listKinds.has('task') ? '📌'
          : listKinds.has('event') || listKinds.has('agenda') ? '📅'
            : listKinds.has('file') ? '📎' : '📋';
    return [responseHeading(heading.replace(/\.$/u, ''), icon, persona), '', ...lines,
      ...(more ? [english ? 'There are more results. Ask to continue.' : persona === 'ringkas' ? 'Masih ada hasil lain. Minta lanjutannya bila diperlukan.' : persona === 'tegas' ? 'Masih ada lanjutannya—bilang aja kalau mau gue keluarin semua.' : 'Masih ada lanjutannya—bilang aja kalau kamu mau lihat semua.'] : [])].join('\n');
  }
  if (unverifiedSuccess(proposed, evidence)) return english
    ? 'No changes were saved.'
    : 'Belum ada perubahan yang tersimpan.';
  return proposed;
}
