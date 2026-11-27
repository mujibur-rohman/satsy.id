import { describe, expect, it, vi } from 'vitest';
import type { ConfigService } from '@nestjs/config';
import type { User } from '../../database/entities/index.js';
import { AgentService } from './agent.service.js';
import { clearSchedule } from './clear-schedule.js';
import { itemCreateReceipt } from './turn-evidence.js';
import type { ResponsesClient } from './responses-client.js';
import type { MemoriesService } from '../memories/memories.service.js';

const now = new Date('2026-09-30T07:43:00.000Z');
const user = { id: 'user-1', locale: 'id-ID', timezone: 'Asia/Jakarta' } as User;

describe('clear local schedules', () => {
  it('resolves the evening clock on the local date without asking again', () => {
    expect(clearSchedule('nanti malam jemppput adik jam 8', now, 'Asia/Jakarta')).toEqual({
      kind: 'reminder', title: 'Jemput adik', dueAt: '2026-09-30T20:00:00+07:00',
      endsAt: null, leadMinutes: 30,
    });
    expect(clearSchedule('nanti malam jemput adik jam 8', new Date('2026-09-30T14:00:00Z'), 'Asia/Jakarta')).toBeUndefined();
    expect(clearSchedule('nanti malam jangan jemput adik jam 8', now, 'Asia/Jakarta')).toBeUndefined();
    expect(clearSchedule('besok siang meeting dengan client jam 2', now, 'Asia/Jakarta')).toEqual({
      kind: 'event', title: 'Meeting dengan client', dueAt: '2026-10-01T14:00:00+07:00',
      endsAt: '2026-10-01T15:00:00+07:00', leadMinutes: 30,
    });
  });

  it('reads colloquial evening spellings and "malam ini" as evening', () => {
    expect(clearSchedule('nanti malem futsal jam 8', now, 'Asia/Jakarta')).toMatchObject({
      title: 'Futsal', dueAt: '2026-09-30T20:00:00+07:00',
    });
    expect(clearSchedule('besok mlm nonton bola jam 7', now, 'Asia/Jakarta')).toMatchObject({
      title: 'Nonton bola', dueAt: '2026-10-01T19:00:00+07:00',
    });
    // 07:30 local: "malam ini … jam 8" is 20:00 today, never 08:00.
    const morning = new Date('2026-09-30T00:30:00Z');
    expect(clearSchedule('malam ini nonton bola jam 8', morning, 'Asia/Jakarta')).toMatchObject({
      dueAt: '2026-09-30T20:00:00+07:00',
    });
    expect(clearSchedule('malem ini nonton bola jam 8', morning, 'Asia/Jakarta')).toMatchObject({
      dueAt: '2026-09-30T20:00:00+07:00',
    });
  });

  it('saves immediately and formats the verified result with the default persona', async () => {
    const create = vi.fn(async (args: Record<string, unknown>) => JSON.stringify({
      ok: true, kind: 'reminder', title: args.title, due_at: args.due_at,
      lead_minutes: args.lead_minutes, body: null, recurrence: null,
    }));
    const client = { isConfigured: true, create: vi.fn() } as unknown as ResponsesClient;
    const agent = new AgentService(client, [{
      definition: { name: 'create_item', type: 'function', description: '', strict: true, parameters: {} },
      run: create,
    }], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce', routerPercent: 100 }) } as unknown as ConfigService);
    const reply = await agent.respond({ user, preference: null, text: 'nanti malam jemput adik jam 8', now, messageId: 'message-1' });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'reminder', title: 'Jemput adik', due_at: '2026-09-30T20:00:00+07:00',
    }), expect.anything());
    expect(reply.text).toContain('*⏰ Pengingat terpasang*\n\nJemput adik\n🗓️ Hari ini, Rabu 30 Sep · 20.00');
    expect(reply.text).toContain('20.00');
    expect(client.create).not.toHaveBeenCalled();
  });

  it('uses an earlier clear request when the user answers a needless confirmation', async () => {
    const create = vi.fn(async (args: Record<string, unknown>) => JSON.stringify({
      ok: true, kind: 'reminder', title: args.title, due_at: args.due_at,
      lead_minutes: args.lead_minutes,
    }));
    const client = { isConfigured: true, create: vi.fn() } as unknown as ResponsesClient;
    const agent = new AgentService(client, [{
      definition: { name: 'create_item', type: 'function', description: '', strict: true, parameters: {} },
      run: create,
    }], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce', routerPercent: 100 }) } as unknown as ConfigService);
    const reply = await agent.respond({ user, preference: null, text: 'benar', now, messageId: 'message-2',
      history: [
        { role: 'user', content: 'nanti malam jemput adik jam 8' },
        { role: 'assistant', content: 'Konfirmasi: pengingat jemput adik untuk malam ini jam 8, benar?' },
      ],
    });
    expect(create).toHaveBeenCalledOnce();
    expect(reply.text).toContain('*⏰ Pengingat terpasang*');
    expect(client.create).not.toHaveBeenCalled();
  });

  it('uses the newest meeting instead of an older pickup after "benar"', async () => {
    const create = vi.fn(async (args: Record<string, unknown>) => JSON.stringify({
      ok: true, kind: args.kind, title: args.title, due_at: args.due_at,
      ends_at: args.ends_at, lead_minutes: args.lead_minutes,
    }));
    const client = { isConfigured: true, create: vi.fn() } as unknown as ResponsesClient;
    const agent = new AgentService(client, [{
      definition: { name: 'create_item', type: 'function', description: '', strict: true, parameters: {} },
      run: create,
    }], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce', routerPercent: 100 }) } as unknown as ConfigService);
    const reply = await agent.respond({ user, preference: null, text: 'benar', now: new Date('2026-09-30T08:20:00Z'), messageId: 'message-3',
      history: [
        { role: 'user', content: 'nanti malam jemput adik jam 8' },
        { role: 'assistant', content: '*⏰ Pengingat terpasang*\nJemput adik' },
        { role: 'user', content: 'besok siang meeting dengan client jam 2' },
        { role: 'assistant', content: 'Meeting dengan client besok siang jam 2, benar?' },
      ],
    });
    expect(create).toHaveBeenCalledWith(expect.objectContaining({
      kind: 'event', title: 'Meeting dengan client', due_at: '2026-10-01T14:00:00+07:00',
    }), expect.anything());
    expect(reply.text).toContain('Meeting dengan client');
    expect(reply.text).not.toContain('Jemput adik');
    expect(client.create).not.toHaveBeenCalled();
  });

  it('creates a clearly timed meeting immediately', async () => {
    const create = vi.fn(async (args: Record<string, unknown>) => JSON.stringify({
      ok: true, kind: args.kind, title: args.title, due_at: args.due_at,
      ends_at: args.ends_at, lead_minutes: args.lead_minutes,
    }));
    const client = { isConfigured: true, create: vi.fn() } as unknown as ResponsesClient;
    const agent = new AgentService(client, [{
      definition: { name: 'create_item', type: 'function', description: '', strict: true, parameters: {} },
      run: create,
    }], { isConfigured: false } as MemoriesService,
    { getOrThrow: () => ({ routerMode: 'enforce', routerPercent: 100 }) } as unknown as ConfigService);
    const reply = await agent.respond({ user, preference: null,
      text: 'besok siang meeting dengan client jam 2', now: new Date('2026-09-30T08:19:00Z'), messageId: 'meeting-1' });
    expect(create).toHaveBeenCalledOnce();
    expect(reply.text).toContain('Meeting dengan client');
    expect(client.create).not.toHaveBeenCalled();
  });

  it('does not trust a model reply that omits the heading after a verified save', () => {
    expect(itemCreateReceipt([{ name: 'create_item', args: {}, result: {
      ok: true, kind: 'reminder', title: 'Jemput adik', due_at: '2026-09-30T20:00:00+07:00',
    } }], false, 'Asia/Jakarta')).toContain('*⏰ Pengingat terpasang*');
  });
});
