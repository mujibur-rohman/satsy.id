import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { AgentConfig } from '../../config/configuration.js';
import type { User } from '../../database/entities/index.js';
import type { FinanceService } from '../finance/finance.service.js';
import type { MemoriesService } from '../memories/memories.service.js';
import { AgentService } from './agent.service.js';
import type { ResponsesClient } from './responses-client.js';
import { CreateFinancialTransactionTool, CreateFinancialTransactionsTool, DeleteFinancialTransactionsTool, GetFinancialReportTool, GetLargestFinancialExpenseTool, SearchFinancialTransactionsTool, SearchFinancialTransactionsByTimeTool, ListFinancialBudgetsTool, CreateFinancialBudgetTool, UpdateFinancialBudgetTool, DeleteFinancialBudgetTool } from './tools/finance-tools.js';
import { acceptedIntent, allowedTools, financeCaptureIntent, financeRecentCorrection, financeTimeCorrectionIntent, routerReply, ROUTER_INSTRUCTIONS, situationFor, type Intent } from './semantic-router.js';
import { financialBudgetReceipt, financialCreateReceipt, financialUpdateReceipt, permitsCall, stateFromEvidence } from './turn-evidence.js';
import { collapseFinanceAmountCorrections, correctedFinanceAmount } from './financial-amount-correction.js';
import { mostRecentNamedDay, resolveYearlessFinanceDate, transactionDayListing, largestExpensePeriod } from './finance-read-intent.js';

const intent = (entity: 'finance' | 'budget', operation: 'create' | 'read' | 'update' | 'delete'): Intent => ({
  scope: 'in_scope', confidence: 1, actions: [{ entity, operation, explicitMutation: operation !== 'read' }],
  needsClarification: false, conversation: 'none', effort: 'simple', needsMemory: false,
  hasOutOfScopePart: false, allResults: false, readMode: 'none', requestedLimit: null,
  dueAfter: null, dueBefore: null, timePreset: 'none', mutationDatePreset: 'none',
});
/** Scripts the receipt model calls in order; the model, not keyword matching, decides. */
const receiptModel = (...replies: ({ request: string } | Record<string, unknown>)[]) => ({
  isConfigured: true,
  create: replies.reduce((mock, reply) => mock.mockResolvedValueOnce({
    text: null, usage: { inputTokens: 0, outputTokens: 0, cachedTokens: 0, reasoningTokens: 0 },
    toolCalls: [{ type: 'function_call', call_id: 'receipt',
      name: 'request' in reply ? 'classify_receipt_request' : 'read_receipt',
      arguments: JSON.stringify('request' in reply ? { userWants: 'test', ...reply } : {
        isPaymentProof: true, missing: 'none', type: 'expense', amountIdr: null, description: null,
        merchant: null, category: null, occurredAt: null, paymentSource: null, ...reply,
      }) }],
  }), vi.fn()),
});
const user = { id: 'owner', timezone: 'Asia/Jakarta' } as User;
const context = { user, now: new Date('2026-09-26T00:30:00.000Z') };

describe('chat finance tools', () => {
  it('confirms a saved budget with category, limit and cadence', () => {
    expect(financialBudgetReceipt([{ name: 'create_financial_budget', args: {}, result: {
      ok: true, category: 'makanan', limitIdr: 1000000, cadence: 'monthly',
    } }], false)).toBe('*🎯 Budget tercatat*\n\nmakanan\n💵 Batas: Rp1.000.000 per bulan');
  });
  it('uses the verified budget result when the model replies with only a category', async () => {
    const usage = { inputTokens: 10, outputTokens: 5, cachedTokens: 0, reasoningTokens: 0 };
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'route', name: 'classify_intent', arguments: JSON.stringify(intent('budget', 'create')) }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'budget', name: 'create_financial_budget', arguments: JSON.stringify({ cadence: 'monthly', limit_idr: 1000000, category: 'makanan' }) }], usage })
      .mockResolvedValueOnce({ text: 'makanan', toolCalls: [], usage }) };
    const createBudget = vi.fn().mockResolvedValue({ id: 'budget-1', category: 'makanan', limitIdr: 1000000, cadence: 'monthly' });
    const agent = new AgentService(client as unknown as ResponsesClient, [
      new CreateFinancialBudgetTool({ createBudget } as unknown as FinanceService),
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce', routerPercent: 100, routerModel: 'test-router', degradedModel: 'test', complexModel: 'test', maxOutputTokens: 4096 }) } as unknown as ConfigService);
    const reply = await agent.respond({ user: { ...user, locale: 'id-ID' }, preference: null,
      text: 'set budget makan 1 juta sebulan', now: new Date('2026-09-26T15:25:00.000Z') });
    expect(createBudget).toHaveBeenCalledOnce();
    expect(reply.text).toBe('*🎯 Budget tercatat*\n\nmakanan\n💵 Batas: Rp1.000.000 per bulan');
  });
  it('offers a captionless receipt and records it once after the user agrees', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'receipt-1', type: 'expense', amountIdr: 40000,
      description: 'Makan dan minum', occurredAt: '2026-09-26T15:25:00.000Z', paymentSource: 'GOPAY' });
    const details = { amountIdr: 40000, category: 'makanan', description: 'Makan dan minum', paymentSource: 'GOPAY' };
    const model = receiptModel(details, { request: 'offer_accepted' }, details);
    const agent = new AgentService(model as unknown as ResponsesClient, [
      new CreateFinancialTransactionTool({ create } as unknown as FinanceService),
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce' }) } as unknown as ConfigService);
    const reply = await agent.respond({ user: { ...user, locale: 'id-ID' }, preference: null,
      text: '<isi-lampiran nama="struk.jpg" jenis="receipt" deskripsi="Struk makanan dan minuman">\nTotal Disc. -30,000\nTotal\n40,000\nPAYMENT GOPAY\n</isi-lampiran>',
      messageId: 'photo-message', now: new Date('2026-09-26T15:25:00.000Z') });
    expect(create).not.toHaveBeenCalled();
    expect(reply.text).toContain('Foto tersimpan');
    expect(reply.text).toContain('Rp40.000');
    expect(reply.text).toContain('Mau aku catat sebagai pengeluaran?');
    const agreed = await agent.respond({ user: { ...user, locale: 'id-ID' }, preference: null,
      text: 'iya', now: new Date('2026-09-26T15:26:00.000Z'), conversationState: reply.conversationState });
    expect(create).toHaveBeenCalledOnce();
    expect(create).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({
      type: 'expense', amountIdr: 40000, paymentSource: 'GOPAY', category: 'makanan',
    }), 'photo-message');
    expect(agreed.text).toContain('Rp40.000');
    expect(agreed.text).toContain('GOPAY');
    expect(model.create).toHaveBeenCalledTimes(3);
  });
  it('uses the second receipt and its photo after a shorthand total answer', async () => {
    const create = vi.fn().mockImplementation(async (_user, dto, sourceMessageId) => ({
      id: sourceMessageId === 'first-photo' ? 'receipt-1' : 'receipt-2',
      ...dto, attachment: { id: sourceMessageId === 'first-photo' ? 'first-file' : 'second-file' },
    }));
    const model = receiptModel(
      { amountIdr: 70000, description: 'Karis Jaya Shop' },
      { missing: 'amount' },
      { request: 'offer_accepted' }, { missing: 'amount' },
      { request: 'missing_detail' }, { amountIdr: 40000 },
    );
    const agent = new AgentService(model as unknown as ResponsesClient, [
      new CreateFinancialTransactionTool({ create } as unknown as FinanceService),
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce' }) } as unknown as ConfigService);
    const first = await agent.respond({ user: { ...user, locale: 'id-ID' }, preference: null,
      text: '<isi-lampiran nama="struk-pertama.jpg" jenis="receipt" deskripsi="Struk Karis Jaya Shop">\nTotal Rp70.000\n</isi-lampiran>',
      messageId: 'first-photo', now: new Date('2026-09-26T15:20:00.000Z') });
    expect(first.text).toContain('Rp70.000');
    const secondPhotoTime = new Date('2026-09-26T15:22:00.000Z');
    const secondPhoto = await agent.respond({ user: { ...user, locale: 'id-ID' }, preference: null,
      text: '<isi-lampiran nama="struk-kedua.jpg" jenis="receipt" deskripsi="Struk belanja dengan total tidak terbaca">\nTotal (tidak terbaca)\n</isi-lampiran>',
      messageId: 'second-photo', now: secondPhotoTime, conversationState: first.conversationState });
    expect(secondPhoto.text).toContain('Berapa total');
    expect(secondPhoto.conversationState?.pendingReceipt?.messageId).toBe('second-photo');
    const answerTime = new Date('2026-09-26T15:23:00.000Z');
    const second = await agent.respond({ user: { ...user, locale: 'id-ID' }, preference: null,
      text: 'ya sebagai pengeluaran', now: answerTime, conversationState: secondPhoto.conversationState });
    expect(second.text).toContain('Berapa total');
    const third = await agent.respond({ user: { ...user, locale: 'id-ID' }, preference: null,
      text: 'totalnya 40rb', now: answerTime, messageId: 'amount-answer', conversationState: second.conversationState });
    // The first receipt was only offered; the user moved on without agreeing.
    expect(create).toHaveBeenCalledTimes(1);
    expect(create).toHaveBeenLastCalledWith(expect.anything(), expect.objectContaining({
      amountIdr: 40000, merchant: undefined, description: 'Transaksi dari struk',
      occurredAt: secondPhotoTime.toISOString(),
    }), 'second-photo');
    expect(third.text).toContain('Rp40.000');
    expect(third.text).not.toContain('Karis Jaya Shop');
    expect(model.create).toHaveBeenCalledTimes(6);
  });
  it('resolves a yearless finance date to the latest day that has passed locally', () => {
    const now = new Date('2026-09-26T15:11:00Z');
    expect(mostRecentNamedDay('1 September', now, 'Asia/Jakarta')).toBe('2026-09-01');
    expect(mostRecentNamedDay('1 Desember', now, 'Asia/Jakarta')).toBe('2025-12-01');
    expect(mostRecentNamedDay('1 Desember 2024', now, 'Asia/Jakarta')).toBe('2024-12-01');
    expect(resolveYearlessFinanceDate('berapa pengeluaran 1 Desember?', now, 'Asia/Jakarta'))
      .toBe('berapa pengeluaran 1 Desember 2025?');
    expect(resolveYearlessFinanceDate('ingatkan bayar 1 Desember', now, 'Asia/Jakarta'))
      .toBe('ingatkan bayar 1 Desember');
    expect(transactionDayListing('transaksi tanggal 1 September apa aja?', now, 'Asia/Jakarta')).toBe('2026-09-01');
    expect(transactionDayListing('hapus transaksi tanggal 1 September', now, 'Asia/Jakarta')).toBeUndefined();
    expect(largestExpensePeriod('pengeluaran paling besar minggu ini apa?')).toBe('week');
  });
  it('lists transactions on the resolved date without asking for a year', async () => {
    const list = vi.fn().mockResolvedValue({ total: 1, nextOffset: null, items: [{
      id: 'tx-1', type: 'expense', amountIdr: 25000, merchant: 'Tol',
      occurredAt: '2026-09-01T01:00:00.000Z',
    }] });
    const model = { isConfigured: true, create: vi.fn() };
    const agent = new AgentService(model as unknown as ResponsesClient, [
      new SearchFinancialTransactionsTool({ list } as unknown as FinanceService),
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce' }) } as unknown as ConfigService<AgentConfig>);
    const reply = await agent.respond({ user, preference: null,
      text: 'transaksi tanggal 1 September apa aja?', now: new Date('2026-09-26T15:11:00Z') });
    expect(list).toHaveBeenCalledWith('owner', {
      search: undefined, from: '2026-08-31T17:00:00.000Z', to: '2026-09-01T17:00:00.000Z',
      offset: 0, limit: 30,
    });
    expect(reply.text).toContain('1 September 2026');
    expect(reply.text).toContain('Tol');
    expect(model.create).not.toHaveBeenCalled();
  });
  it('answers largest expense with the stored transaction rather than a category total', async () => {
    const largestExpense = vi.fn().mockResolvedValue({
      id: 'laptop-1', type: 'expense', amountIdr: 1250500, merchant: 'Laptop',
      category: 'lainnya', occurredAt: '2026-09-26T11:18:00.000Z',
    });
    const model = { isConfigured: true, create: vi.fn() };
    const agent = new AgentService(model as unknown as ResponsesClient, [
      new GetLargestFinancialExpenseTool({ largestExpense } as unknown as FinanceService),
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce' }) } as unknown as ConfigService<AgentConfig>);
    const reply = await agent.respond({ user, preference: null,
      text: 'pengeluaran paling besar minggu ini apa?', now: new Date('2026-09-26T15:13:00Z') });
    expect(largestExpense).toHaveBeenCalledWith('owner', '2026-09-20T17:00:00.000Z', '2026-09-27T17:00:00.000Z');
    expect(reply.text).toContain('Laptop');
    expect(reply.text).toContain('Rp1.250.500');
    expect(reply.text).not.toContain('kategori lainnya');
    expect(model.create).not.toHaveBeenCalled();
  });
  it('treats an immediate price correction as one purchase', () => {
    expect(collapseFinanceAmountCorrections('bayar parkir 2k\neh 5k')).toBe('bayar parkir 5k');
    expect(collapseFinanceAmountCorrections('bayar parkir 2k\neh 5k\nlewat cash'))
      .toBe('bayar parkir 5k\nlewat cash');
    expect(collapseFinanceAmountCorrections('kopi 20k dan makan 50k\neh 5k'))
      .toBe('kopi 20k dan makan 50k\neh 5k');
    expect(collapseFinanceAmountCorrections('bayar parkir 2k\nminum kopi 5k'))
      .toBe('bayar parkir 2k\nminum kopi 5k');
    expect(correctedFinanceAmount('eh 5k')).toBe(5000);
    expect(correctedFinanceAmount('maksudnya Rp 5.000')).toBe(5000);
  });
  it('records one corrected amount from a burst before the bot replies', async () => {
    const usage = { inputTokens: 10, outputTokens: 5, cachedTokens: 0, reasoningTokens: 0 };
    const create = vi.fn().mockResolvedValue({
      id: 'parking-1', type: 'expense', amountIdr: 5000, merchant: 'Parkir',
      occurredAt: '2026-09-26T15:01:00.000Z', paymentSource: null,
    });
    const client = { isConfigured: true, create: vi.fn()
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'route', name: 'classify_intent', arguments: JSON.stringify(intent('finance', 'create')) }], usage })
      .mockResolvedValueOnce({ text: null, toolCalls: [{ type: 'function_call', call_id: 'save', name: 'create_financial_transaction', arguments: JSON.stringify({
        type: 'expense', amount_idr: 5000, occurred_at: '2026-09-26T15:01:00.000Z',
        merchant: 'Parkir', description: null, category: 'transportasi', payment_source: null,
      }) }], usage })
      .mockResolvedValueOnce({ text: 'Tercatat.', toolCalls: [], usage }) };
    const agent = new AgentService(client as unknown as ResponsesClient, [
      new CreateFinancialTransactionTool({ create } as unknown as FinanceService),
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce', routerPercent: 100, routerModel: 'test-router', degradedModel: 'test', complexModel: 'test', maxOutputTokens: 4096 }) } as unknown as ConfigService<AgentConfig>);
    const reply = await agent.respond({ user: { ...user, locale: 'id-ID' }, preference: null,
      text: 'bayar parkir 2k\neh 5k', now: new Date('2026-09-26T15:02:00Z') });
    expect(JSON.parse(client.create.mock.calls[0]![0].input[1].content).message).toBe('bayar parkir 5k');
    expect(create).toHaveBeenCalledOnce();
    expect(create).toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ amountIdr: 5000 }), undefined);
    expect(reply.text).toContain('Rp5.000');
    expect(reply.text).not.toContain('Rp2.000');
  });
  it('routes a new expense as creation and asks for a missing amount', () => {
    const mistakenLookup = intent('finance', 'read');
    const missing = financeCaptureIntent('beli kopi cash tadi pagi', mistakenLookup);
    expect(missing.scope).toBe('unclear');
    expect(missing.actions).toEqual([{ entity: 'finance', operation: 'create', explicitMutation: true }]);
    expect(routerReply(missing, false)).toBe('Harganya berapa?');
    expect(financeCaptureIntent('makan tadi pagi lewat cash 20rb', intent('finance', 'update')).actions)
      .toEqual([{ entity: 'finance', operation: 'create', explicitMutation: true }]);
    expect(financeCaptureIntent('catat Rp 1.250.500 untuk laptop', mistakenLookup).scope).toBe('in_scope');
    const pending = { version: 1 as const, at: '2026-09-26T02:00:00Z',
      actions: missing.actions, pendingQuestion: 'Harganya berapa?', results: [], successfulMutations: [] };
    expect(financeCaptureIntent('20rb', mistakenLookup, pending).scope).toBe('in_scope');
    expect(financeCaptureIntent('20rb', mistakenLookup, pending).actions[0]?.operation).toBe('create');
    expect(financeCaptureIntent('20rb', mistakenLookup)).toEqual(mistakenLookup);
    expect(financeCaptureIntent('cari pembelian kopi tadi pagi', mistakenLookup)).toEqual(mistakenLookup);
    expect(financeCaptureIntent('kalau beli kopi besok', mistakenLookup)).toEqual(mistakenLookup);
    expect(financeCaptureIntent('makan siang sama Budi besok', mistakenLookup)).toEqual(mistakenLookup);
    expect(financeCaptureIntent('catat Rp100.000 untuk budget makan', mistakenLookup)).toEqual(mistakenLookup);
  });

  it('confirms a saved transaction with amount, subject, time and payment source', () => {
    const receipt = financialCreateReceipt([{
      name: 'create_financial_transaction', args: {}, result: {
        ok: true, type: 'expense', amountIdr: 20000, merchant: 'kopi',
        occurredAt: '2026-09-26T02:00:00.000Z', paymentSource: 'cash',
      },
    }], false, 'Asia/Jakarta');
    expect(receipt).toContain('*💸 Pengeluaran tercatat*\n\nkopi\n💵 Nominal: Rp20.000');
    expect(receipt).toContain('kopi');
    expect(receipt).toContain('cash');
    expect(receipt).toContain('09.00');
  });

  it('uses the just saved transaction for a time-only correction', () => {
    const state = stateFromEvidence(intent('finance', 'create'), [{
      name: 'create_financial_transaction', args: {}, result: {
        ok: true, id: 'fuel-1', title: 'SPBU/Bensin', type: 'expense', amountIdr: 80000,
        occurredAt: '2026-09-25T02:00:00.000Z', paymentSource: null,
      },
    }], 'Tercatat: Pengeluaran Rp80.000 — SPBU/Bensin · 25 September pukul 09.00.',
    new Date('2026-09-26T14:24:00Z'));
    expect(state.recentTransaction).toEqual({
      id: 'fuel-1', title: 'SPBU/Bensin', occurredAt: '2026-09-25T02:00:00.000Z',
    });
    const corrected = financeTimeCorrectionIntent('ubah ke jam 12 siang', intent('finance', 'read'), state);
    expect(corrected.scope).toBe('in_scope');
    expect(corrected.actions).toEqual([{ entity: 'finance', operation: 'update', explicitMutation: true }]);
    expect(financeTimeCorrectionIntent('ubah ke jam 12 siang', intent('finance', 'read')))
      .toEqual(intent('finance', 'read'));
    expect(financeRecentCorrection('ganti jam 18.00', state)).toEqual({ day: '2026-09-25', hour: 18, minute: 0 });
    expect(financeRecentCorrection('ganti tanggal ke 24 September', state))
      .toEqual({ day: '2026-09-24', hour: 9, minute: 0 });
    expect(financeRecentCorrection('ganti tanggal ke 24 Sep', state))
      .toEqual({ day: '2026-09-24', hour: 9, minute: 0 });
    expect(financeRecentCorrection('ubah ke 24 September jam 18.30', state))
      .toEqual({ day: '2026-09-24', hour: 18, minute: 30 });
    expect(financeRecentCorrection('ubah jamnya ke 12 siang', state))
      .toEqual({ day: '2026-09-25', hour: 12, minute: 0 });
    expect(financeRecentCorrection('ubah ke jam 8 malem', state)).toEqual({ day: '2026-09-25', hour: 20, minute: 0 });
    expect(financeRecentCorrection('ganti jam 7 mlm', state)).toEqual({ day: '2026-09-25', hour: 19, minute: 0 });
    expect(financeRecentCorrection('ganti jam 6', state)).toBeUndefined();
    expect(financeRecentCorrection('ganti tanggal ke 31 September', state)).toBeUndefined();
    expect(financeRecentCorrection('ganti tanggal transaksi sewa ke 24 September', state)).toBeUndefined();
    expect(financeTimeCorrectionIntent('ganti jam 18.00', intent('finance', 'read'), state).actions)
      .toEqual([{ entity: 'finance', operation: 'update', explicitMutation: true }]);
  });
  it('changes the saved amount instead of creating another transaction when eh arrives later', async () => {
    const state = stateFromEvidence(intent('finance', 'create'), [{
      name: 'create_financial_transaction', args: {}, result: {
        ok: true, id: 'parking-1', title: 'Parkir', amountIdr: 2000,
        occurredAt: '2026-09-26T15:01:00.000Z',
      },
    }], 'Tercatat: Parkir Rp2.000.', new Date('2026-09-26T15:01:00Z'));
    const search = vi.fn().mockResolvedValue(JSON.stringify({ ok: true, transactions: [{ id: 'parking-1' }] }));
    const update = vi.fn().mockResolvedValue(JSON.stringify({
      ok: true, id: 'parking-1', title: 'Parkir', amountIdr: 5000,
      occurredAt: '2026-09-26T15:01:00.000Z',
    }));
    const model = { isConfigured: true, create: vi.fn() };
    const agent = new AgentService(model as unknown as ResponsesClient, [
      { definition: { type: 'function', name: 'search_financial_transactions', description: '', strict: true, parameters: {} }, run: search },
      { definition: { type: 'function', name: 'update_financial_transaction', description: '', strict: true, parameters: {} }, run: update },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce' }) } as unknown as ConfigService<AgentConfig>);
    const reply = await agent.respond({ user, preference: null, text: 'eh 5k',
      now: new Date('2026-09-26T15:02:00Z'), conversationState: state });
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      id: 'parking-1', amount_idr: 5000, occurred_at: null,
    }), expect.anything());
    expect(reply.text).toContain('Rp5.000');
    expect(model.create).not.toHaveBeenCalled();
  });
  it('re-reads and updates the exact recent transaction without asking for its title', async () => {
    const state = stateFromEvidence(intent('finance', 'create'), [{
      name: 'create_financial_transaction', args: {}, result: {
        ok: true, id: 'fuel-1', title: 'SPBU/Bensin', type: 'expense', amountIdr: 80000,
        occurredAt: '2026-09-25T02:00:00.000Z',
      },
    }], 'Tercatat: Pengeluaran Rp80.000 — SPBU/Bensin · 25 September pukul 09.00.',
    new Date('2026-09-26T14:24:00Z'));
    let storedAt = '2026-09-25T02:00:00.000Z';
    const search = vi.fn().mockImplementation(async () => JSON.stringify({ ok: true, transactions: [
      { id: 'fuel-1', title: 'SPBU/Bensin', occurredAt: storedAt },
    ] }));
    const update = vi.fn().mockImplementation(async (args) => {
      storedAt = args.occurred_at;
      return JSON.stringify({ ok: true, id: 'fuel-1', title: 'SPBU/Bensin', amountIdr: 80000,
        occurredAt: storedAt });
    });
    const model = { isConfigured: true, create: vi.fn() };
    const agent = new AgentService(model as unknown as ResponsesClient, [
      { definition: { type: 'function', name: 'search_financial_transactions', description: '', strict: true, parameters: {} }, run: search },
      { definition: { type: 'function', name: 'update_financial_transaction', description: '', strict: true, parameters: {} }, run: update },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce' }) } as unknown as ConfigService<AgentConfig>);
    const reply = await agent.respond({ user, preference: null, text: 'ubah ke jam 12 siang',
      now: new Date('2026-09-26T14:25:00Z'), conversationState: state });
    expect(search).toHaveBeenCalledOnce();
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      id: 'fuel-1', occurred_at: '2026-09-25T05:00:00.000Z', amount_idr: null,
    }), expect.anything());
    expect(reply.text).toContain('SPBU/Bensin');
    expect(reply.text).toContain('12.00');
    expect(reply.conversationState?.successfulMutations).toEqual(['update_financial_transaction']);
    const second = await agent.respond({ user, preference: null, text: 'ganti jam 18.00',
      now: new Date('2026-09-26T14:26:00Z'), conversationState: reply.conversationState });
    expect(storedAt).toBe('2026-09-25T11:00:00.000Z');
    expect(second.text).toBe('*💸 Transaksi diperbarui*\n\nSPBU/Bensin\n💵 Nominal: Rp80.000\n🕒 Waktu: 25 September 2026 pukul 18.00');
    const third = await agent.respond({ user, preference: null, text: 'ganti tanggal ke 24 September',
      now: new Date('2026-09-26T14:27:00Z'), conversationState: second.conversationState });
    expect(storedAt).toBe('2026-09-24T11:00:00.000Z');
    expect(third.text).toContain('24 September 2026 pukul 18.00');
    expect(model.create).not.toHaveBeenCalled();
  });
  it('updates both transactions from one bulk save when the user says keduanya', async () => {
    const state = stateFromEvidence(intent('finance', 'create'), [{
      name: 'create_financial_transactions', args: {}, result: {
        ok: true, transactions: [
          { id: 'coffee-1', title: 'Kopi', occurredAt: '2026-09-26T14:56:00.000Z' },
          { id: 'meal-1', title: 'Makan', occurredAt: '2026-09-25T14:56:00.000Z' },
        ],
      },
    }], 'Tercatat: Kopi; Makan.', new Date('2026-09-26T14:56:00Z'));
    expect(state.recentTransactions).toHaveLength(2);
    expect(financeTimeCorrectionIntent('ganti keduanya jam 18.00', intent('finance', 'read'), state).actions)
      .toHaveLength(2);
    const search = vi.fn().mockImplementation(async (args) => JSON.stringify({
      ok: true, transactions: [{
        id: args.search === 'Kopi' ? 'coffee-1' : 'meal-1',
        title: args.search,
      }],
    }));
    const update = vi.fn().mockImplementation(async (args) => JSON.stringify({
      ok: true, id: args.id, title: args.id === 'coffee-1' ? 'Kopi' : 'Makan',
      amountIdr: args.id === 'coffee-1' ? 20000 : 50000,
      occurredAt: args.occurred_at,
    }));
    const agent = new AgentService({ isConfigured: true, create: vi.fn() } as unknown as ResponsesClient, [
      { definition: { type: 'function', name: 'search_financial_transactions', description: '', strict: true, parameters: {} }, run: search },
      { definition: { type: 'function', name: 'update_financial_transaction', description: '', strict: true, parameters: {} }, run: update },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce' }) } as unknown as ConfigService<AgentConfig>);
    const reply = await agent.respond({ user, preference: null, text: 'ganti keduanya jam 18.00',
      now: new Date('2026-09-26T14:57:00Z'), conversationState: state });
    expect(search).toHaveBeenCalledTimes(2);
    expect(update.mock.calls.map(([args]) => [args.id, args.occurred_at])).toEqual([
      ['coffee-1', '2026-09-26T11:00:00.000Z'],
      ['meal-1', '2026-09-25T11:00:00.000Z'],
    ]);
    expect(reply.text).toContain('Kopi');
    expect(reply.text).toContain('Makan');
    expect(reply.conversationState?.recentTransactions).toHaveLength(2);
  });
  it('does not update only one when one of the two saved transactions cannot be verified', async () => {
    const state = stateFromEvidence(intent('finance', 'create'), [{
      name: 'create_financial_transactions', args: {}, result: {
        ok: true, transactions: [
          { id: 'coffee-1', title: 'Kopi', occurredAt: '2026-09-26T14:56:00.000Z' },
          { id: 'meal-1', title: 'Makan', occurredAt: '2026-09-26T14:56:00.000Z' },
        ],
      },
    }], 'Tercatat: Kopi; Makan.', new Date('2026-09-26T14:56:00Z'));
    const search = vi.fn().mockImplementation(async (args) => JSON.stringify({
      ok: true, transactions: args.search === 'Kopi' ? [{ id: 'coffee-1' }] : [],
    }));
    const update = vi.fn();
    const agent = new AgentService({ isConfigured: true, create: vi.fn() } as unknown as ResponsesClient, [
      { definition: { type: 'function', name: 'search_financial_transactions', description: '', strict: true, parameters: {} }, run: search },
      { definition: { type: 'function', name: 'update_financial_transaction', description: '', strict: true, parameters: {} }, run: update },
    ], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce' }) } as unknown as ConfigService<AgentConfig>);
    const reply = await agent.respond({ user, preference: null, text: 'ganti keduanya jam 18.00',
      now: new Date('2026-09-26T14:57:00Z'), conversationState: state });
    expect(search).toHaveBeenCalledTimes(2);
    expect(update).not.toHaveBeenCalled();
    expect(reply.text).toContain('Keduanya belum diubah');
  });
  it('confirms finance updates using stored values', () => {
    expect(financialUpdateReceipt([{ name: 'update_financial_transaction', args: {}, result: {
      ok: true, title: 'Richeese', amountIdr: 125000, occurredAt: '2026-09-26T11:00:00.000Z',
    } }], false, 'Asia/Jakarta')).toBe(
      '*💸 Transaksi diperbarui*\n\nRicheese\n💵 Nominal: Rp125.000\n🕒 Waktu: 26 September 2026 pukul 18.00');
  });
  it('asks for the missing coffee price and recognizes budget actions', () => {
    const missingPrice = { ...intent('finance', 'create'), scope: 'unclear' as const, needsClarification: true };
    expect(acceptedIntent(missingPrice).actions).toEqual(missingPrice.actions);
    expect(routerReply(missingPrice, false)).toBe('Harganya berapa?');
    expect(situationFor(missingPrice)).toContain('ask how much it cost');
    expect(ROUTER_INSTRUCTIONS).toContain('beli kopi cash tadi pagi');
    expect(allowedTools(intent('budget', 'read')).has('list_financial_budgets')).toBe(true);
    expect(allowedTools(intent('budget', 'create')).has('create_financial_budget')).toBe(true);
    expect(allowedTools(intent('budget', 'delete')).has('delete_financial_budget')).toBe(true);
  });
  it('requires every amount before creating any row in a batch', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'saved', merchant: 'kopi' });
    const tool = new CreateFinancialTransactionsTool({ create } as unknown as FinanceService);
    const transactions = [
      { type: 'expense', amount_idr: 18000, occurred_at: '2026-09-26T08:00:00+07:00', merchant: 'kopi', description: null, category: 'makanan', payment_source: 'cash' },
      { type: 'expense', amount_idr: null, occurred_at: '2026-09-26T08:00:00+07:00', merchant: 'roti', description: null, category: 'makanan', payment_source: 'cash' },
    ];
    expect(JSON.parse(await tool.run({ transactions }, context)).ok).toBe(false);
    expect(create).not.toHaveBeenCalled();
    transactions[1]!.amount_idr = 12000;
    expect(JSON.parse(await tool.run({ transactions }, { ...context, now: new Date('2026-09-26T03:30:00Z') })).count).toBe(2);
    expect(create).toHaveBeenCalledTimes(2);
  });

  it('uses user-local calendar boundaries for reports', async () => {
    const summary = vi.fn().mockResolvedValue({ income: 100000, expense: 35000 });
    const tool = new GetFinancialReportTool({ summary } as unknown as FinanceService);
    const daily = JSON.parse(await tool.run({ period: 'today' }, context));
    expect(daily.balance).toBe(65000);
    expect(summary).toHaveBeenLastCalledWith('owner', '2026-09-25T17:00:00.000Z', '2026-09-26T17:00:00.000Z', 'Asia/Jakarta');
    await tool.run({ period: 'week' }, context);
    expect(summary).toHaveBeenLastCalledWith('owner', '2026-09-20T17:00:00.000Z', '2026-09-27T17:00:00.000Z', 'Asia/Jakarta');
    await tool.run({ period: 'month' }, context);
    expect(summary).toHaveBeenLastCalledWith('owner', '2026-08-31T17:00:00.000Z', '2026-09-30T17:00:00.000Z', 'Asia/Jakarta');
  });

  it('filters afternoon transactions with local time boundaries', async () => {
    const list = vi.fn().mockResolvedValue({ items: [{ id: 'coffee', merchant: 'kopi' }], total: 1, nextOffset: null });
    const tool = new SearchFinancialTransactionsByTimeTool({ list } as unknown as FinanceService);
    const result = JSON.parse(await tool.run({ day: 'today', part: 'afternoon', offset: 0 }, context));
    expect(result.transactions[0].id).toBe('coffee');
    expect(list).toHaveBeenCalledWith('owner', {
      from: '2026-09-26T08:00:00.000Z', to: '2026-09-26T11:00:00.000Z', offset: 0, limit: 30,
    });
    await tool.run({ day: 'most_recent', part: 'morning', offset: 0 }, {
      ...context, now: new Date('2026-09-25T17:14:00Z'),
    });
    expect(list).toHaveBeenLastCalledWith('owner', {
      from: '2026-09-24T22:00:00.000Z', to: '2026-09-25T05:00:00.000Z', offset: 0, limit: 30,
    });
  });

  it('limits bulk deletion and budget edits to rows read this turn', () => {
    const deletion = intent('finance', 'delete');
    expect(allowedTools(deletion).has('delete_financial_transactions')).toBe(true);
    const found = { name: 'search_financial_transactions', args: {}, result: { ok: true, transactions: [{ id: 'a' }, { id: 'b' }] } };
    expect(permitsCall(deletion, 'delete_financial_transactions', { ids: ['a', 'b'] }, [])).toBe(false);
    expect(permitsCall(deletion, 'delete_financial_transactions', { ids: ['a', 'b'] }, [found])).toBe(true);
    expect(permitsCall(deletion, 'delete_financial_transactions', { ids: ['a', 'c'] }, [found])).toBe(false);
    const budget = intent('budget', 'update');
    expect(allowedTools(budget).has('update_financial_budget')).toBe(true);
    expect(permitsCall(budget, 'update_financial_budget', { id: 'budget-1' }, [])).toBe(false);
    expect(permitsCall(budget, 'update_financial_budget', { id: 'budget-1' }, [{ name: 'list_financial_budgets', args: {}, result: { ok: true, budgets: [{ id: 'budget-1' }] } }])).toBe(true);
  });

  it('calls finance service for multiple deletes and budget CRUD', async () => {
    const service = {
      remove: vi.fn().mockResolvedValue(undefined),
      budgetsList: vi.fn().mockResolvedValue([{ id: 'budget-1', category: 'makanan', limitIdr: 100000 }]),
      createBudget: vi.fn().mockResolvedValue({ id: 'budget-1', category: 'makanan', limitIdr: 100000 }),
      updateBudget: vi.fn().mockResolvedValue({ id: 'budget-1', category: 'makanan', limitIdr: 150000 }),
      deleteBudget: vi.fn().mockResolvedValue(undefined),
    } as unknown as FinanceService;
    const deleted = JSON.parse(await new DeleteFinancialTransactionsTool(service).run({ ids: ['a', 'b'] }, context));
    expect(deleted.count).toBe(2);
    expect((service.remove as ReturnType<typeof vi.fn>).mock.calls).toEqual([['owner', 'a'], ['owner', 'b']]);
    expect(JSON.parse(await new ListFinancialBudgetsTool(service).run({}, context)).total).toBe(1);
    expect(JSON.parse(await new CreateFinancialBudgetTool(service).run({ cadence: 'weekly', limit_idr: 100000, category: 'makanan' }, context)).id).toBe('budget-1');
    expect(service.createBudget).toHaveBeenCalledWith(user, { cadence: 'weekly', limitIdr: 100000, category: 'makanan' });
    expect(JSON.parse(await new CreateFinancialBudgetTool(service).run({ cadence: 'daily', limit_idr: 50000, category: 'makanan' }, context)).id).toBe('budget-1');
    expect(service.createBudget).toHaveBeenCalledWith(user, { cadence: 'daily', limitIdr: 50000, category: 'makanan' });
    expect(JSON.parse(await new UpdateFinancialBudgetTool(service).run({ id: 'budget-1', cadence: null, limit_idr: 150000, category: null }, context)).limitIdr).toBe(150000);
    expect(service.updateBudget).toHaveBeenCalledWith('owner', 'budget-1', { limitIdr: 150000 });
    await new UpdateFinancialBudgetTool(service).run({ id: 'budget-1', cadence: 'daily', limit_idr: null, category: null }, context);
    expect(service.updateBudget).toHaveBeenCalledWith('owner', 'budget-1', { cadence: 'daily' });
    expect(JSON.parse(await new DeleteFinancialBudgetTool(service).run({ id: 'budget-1' }, context)).ok).toBe(true);
    expect(service.deleteBudget).toHaveBeenCalledWith('owner', 'budget-1');
  });
});
