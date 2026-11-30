import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { User } from '../../../database/entities/index.js';
import type { FinanceService } from '../../finance/finance.service.js';
import type { MemoriesService } from '../../memories/memories.service.js';
import { AgentService } from '../agent.service.js';
import type { ResponsesClient } from '../responses-client.js';
import { CreateFinancialTransactionTool } from '../tools/finance-tools.js';

const usage = { inputTokens: 10, outputTokens: 5, cachedTokens: 0, reasoningTokens: 0 };
const user = { id: 'owner', timezone: 'Asia/Jakarta', locale: 'id-ID' } as User;
const now = new Date('2026-11-30T02:48:00.000Z');
const paidAt = '2026-11-09T19:15:29+07:00';
const slip = (type = 'receipt') =>
  `<isi-lampiran nama="struk.jpg" jenis="${type}" deskripsi="Bukti transfer ATM BCA">\nATM BCA\n09/11/26 19:15:29\nTRANSFER\nJUMLAH: RP 5,400,000.00\n</isi-lampiran>`;
const captioned = (caption: string, type?: string) => `${caption}\n\n${slip(type)}`;

const decision = (overrides: Record<string, unknown> = {}) => ({
  request: 'payment_purpose', isPaymentProof: true, missing: 'none', type: 'expense', amountIdr: 5400000,
  description: 'Angsuran mobil bulan ke-3', merchant: null, category: null,
  occurredAt: paidAt, paymentSource: 'BCA', ...overrides,
});
/** The general router always picks a reminder here, as it did in the reported chat. */
const reminderIntent = {
  scope: 'unclear', confidence: 0.9,
  actions: [{ entity: 'reminder', operation: 'create', explicitMutation: false }],
  needsClarification: true, conversation: 'none', effort: 'simple', needsMemory: false,
  hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
  dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
};

function setup(...decisions: (Record<string, unknown> | Error)[]) {
  const queue = [...decisions];
  let current: Record<string, unknown> | undefined;
  const model = {
    isConfigured: true,
    create: vi.fn(async (request: { tools?: { name: string }[]; input: { content?: string }[] }) => {
      const tool = request.tools?.[0]?.name;
      if (tool === 'classify_receipt_request' || tool === 'read_receipt') {
        // A file sent alone skips the request call and is only read.
        if (tool === 'classify_receipt_request' || !current) {
          const next = queue.shift();
          if (!next || next instanceof Error) throw next ?? new Error('unexpected receipt call');
          current = next;
        }
        const { request: kind, ...details } = current;
        if (tool === 'read_receipt') current = undefined;
        const args = tool === 'read_receipt' ? details : { userWants: 'test', request: kind };
        if (tool === 'classify_receipt_request' && kind === 'record_declined') current = undefined;
        return { text: null, usage, toolCalls: [{ type: 'function_call', call_id: 'receipt', name: tool, arguments: JSON.stringify(args) }] };
      }
      if (tool === 'classify_intent') {
        return { text: null, usage, toolCalls: [{ type: 'function_call', call_id: 'route', name: tool, arguments: JSON.stringify(reminderIntent) }] };
      }
      return { text: 'Pengingatnya untuk tanggal dan jam berapa?', toolCalls: [], usage };
    }),
  };
  const create = vi.fn(async (_user: unknown, dto: object, _messageId?: string) => ({ id: 'tx-1', ...dto }));
  const agent = new AgentService(model as unknown as ResponsesClient, [
    new CreateFinancialTransactionTool({ create } as unknown as FinanceService),
  ], { isConfigured: false } as MemoriesService,
  { getOrThrow: () => ({ routerMode: 'enforce', routerPercent: 100, routerModel: 'test-router',
    degradedModel: 'test', complexModel: 'test', maxOutputTokens: 4096 }) } as unknown as ConfigService);
  const say = (text: string, more: Partial<Parameters<AgentService['respond']>[0]> = {}) =>
    agent.respond({ user, preference: null, text, now, ...more });
  const receiptCalls = (name?: string) => model.create.mock.calls.filter(([request]) => {
    const tool = request.tools?.[0]?.name;
    return name ? tool === name : tool === 'classify_receipt_request' || tool === 'read_receipt';
  });
  return { say, create, receiptCalls };
}

describe('receipt decisions', () => {
  it.each(['receipt', 'invoice', 'screenshot'])(
    'records a captioned payment even when the file was labelled %s', async (type) => {
      const { say, create } = setup(decision());
      const reply = await say(captioned('bayar angsuran mobil bulan ke-3', type), { messageId: 'photo' });
      expect(create).toHaveBeenCalledExactlyOnceWith(user, expect.objectContaining({
        type: 'expense', amountIdr: 5400000, description: 'Angsuran mobil bulan ke-3',
        occurredAt: paidAt, paymentSource: 'BCA',
      }), 'photo');
      expect(reply.text).toContain('Rp5.400.000');
      expect(reply.text).toContain('9 November 2026');
      expect(reply.conversationState?.pendingReceipt).toBeUndefined();
      expect(reply.usage.inputTokens).toBe(20);
    });

  it('keeps the receipt through an unrelated reply and links the later expense to its photo', async () => {
    const { say, create } = setup(decision({ request: 'unrelated' }), decision({ request: 'unrelated' }), decision());
    const first = await say(captioned('bayar angsuran mobil bulan ke-3'), { messageId: 'photo' });
    const second = await say('itu struk nya', { messageId: 'text-1', conversationState: first.conversationState });
    expect(create).not.toHaveBeenCalled();
    await say('simpan sebagai pengeluaran aja', { messageId: 'text-2', conversationState: second.conversationState });
    expect(create).toHaveBeenCalledExactlyOnceWith(user, expect.objectContaining({ amountIdr: 5400000 }), 'photo');
  });

  it('never records a captionless receipt, whatever the model decides', async () => {
    const { say, create } = setup(decision());
    const reply = await say(slip(), { messageId: 'photo' });
    expect(create).not.toHaveBeenCalled();
    expect(reply.text).toContain('Rp5.400.000');
    expect(reply.text).toContain('Mau aku catat sebagai pengeluaran?');
    expect(reply.conversationState?.pendingReceipt).toMatchObject({ messageId: 'photo', amount: 5400000 });
  });

  it.each([
    ['amount', { amountIdr: null }, 'Berapa total'],
    ['ambiguous date', { missing: 'date' }, 'Tanggal'],
    ['future date', { occurredAt: '2026-12-09T10:00:00+07:00' }, 'Tanggal'],
    ['date without a timezone', { occurredAt: '2026-11-09T19:15:29' }, 'Tanggal'],
    ['possible own transfer', { missing: 'own_transfer' }, 'rekeningmu sendiri'],
  ])('asks instead of recording: %s', async (_name, overrides, question) => {
    const { say, create } = setup(decision(overrides));
    const reply = await say(captioned('bayar angsuran mobil bulan ke-3'), { messageId: 'photo' });
    expect(create).not.toHaveBeenCalled();
    expect(reply.text).toContain(question);
    expect(reply.conversationState?.pendingReceipt?.messageId).toBe('photo');
  });

  it('keeps known details when the answer supplies only the amount', async () => {
    const { say, create } = setup(decision({ amountIdr: null }),
      decision({ description: null, occurredAt: null, paymentSource: null }));
    const first = await say(captioned('bayar angsuran mobil bulan ke-3'), { messageId: 'photo' });
    await say('lima juta empat ratus', { conversationState: first.conversationState });
    expect(create).toHaveBeenCalledExactlyOnceWith(user, expect.objectContaining({
      amountIdr: 5400000, description: 'Angsuran mobil bulan ke-3', occurredAt: paidAt, paymentSource: 'BCA',
    }), 'photo');
  });

  it('records money received as income', async () => {
    const { say, create } = setup(decision({ type: 'income', description: 'Pembayaran klien' }));
    await say(captioned('klien udah bayar'), { messageId: 'photo' });
    expect(create).toHaveBeenCalledWith(user, expect.objectContaining({ type: 'income' }), 'photo');
  });

  it('drops the pending receipt when the user declines', async () => {
    const { say, create } = setup(decision(), decision({ request: 'record_declined' }));
    const first = await say(slip(), { messageId: 'photo' });
    const reply = await say('gausah deh', { conversationState: first.conversationState });
    expect(reply.text).toContain('nggak aku catat');
    expect(reply.conversationState?.pendingReceipt).toBeUndefined();
    expect(create).not.toHaveBeenCalled();
  });

  it('offers to record, without writing, when the model is unavailable', async () => {
    const { say, create, receiptCalls } = setup(new Error('down'), new Error('down'));
    const reply = await say(captioned('bayar angsuran mobil bulan ke-3'), { messageId: 'photo' });
    expect(receiptCalls()).toHaveLength(2);
    expect(create).not.toHaveBeenCalled();
    expect(reply.text).toContain('Berapa total');
    expect(reply.conversationState?.pendingReceipt?.messageId).toBe('photo');
  });

  it('never shows file contents to the call that can authorize a write', async () => {
    const { say, receiptCalls } = setup(decision({ request: 'unrelated' }));
    await say(captioned('ingetin bayar ini bulan depan'), {
      messageId: 'photo', history: [{ role: 'user', content: slip() }, { role: 'assistant', content: 'Oke.' }],
    });
    const content = receiptCalls('classify_receipt_request')[0]![0].input[1]!.content!;
    expect(content).toContain('ingetin bayar ini bulan depan');
    expect(content).not.toContain('JUMLAH');
    expect(receiptCalls('read_receipt')[0]![0].input[1]!.content).toContain('JUMLAH');
  });

  it('does not record a caption on a file that is not proof of payment', async () => {
    const { say, create } = setup(decision({ isPaymentProof: false }));
    const reply = await say(captioned('bayar internet', 'invoice'), { messageId: 'photo' });
    expect(create).not.toHaveBeenCalled();
    expect(reply.conversationState?.pendingReceipt).toBeUndefined();
  });

  it('does not inspect identity documents or several captioned files', async () => {
    const { say, receiptCalls } = setup();
    await say(captioned('ini punya saya', 'identity_document'));
    await say(`${captioned('bayar dua-duanya')}\n\n${slip()}`);
    expect(receiptCalls()).toHaveLength(0);
  });

  it('forgets an unanswered receipt after thirty minutes, even in an active chat', async () => {
    const { say, receiptCalls } = setup(decision());
    const first = await say(slip(), { messageId: 'photo' });
    const later = new Date(now.getTime() + 31 * 60_000);
    await say('iya', { now: later, conversationState: { ...first.conversationState!, at: later.toISOString() } });
    expect(receiptCalls()).toHaveLength(1);
  });
});
