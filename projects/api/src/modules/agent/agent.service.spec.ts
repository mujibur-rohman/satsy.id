import type { ConfigService } from '@nestjs/config';
import type { AgentConfig } from '../../config/configuration.js';
import type { User, UserPreference } from '../../database/entities/index.js';
import { AgentService, MAX_TOOL_TURNS } from './agent.service.js';
import {
  ResponsesClient,
  type ResponseInput,
  type ResponseRequest,
  type ResponseResult,
} from './responses-client.js';
import type { MemoriesService } from '../memories/memories.service.js';
import type { AgentTool } from './tools/agent-tool.js';

const config: AgentConfig = {
  apiKey: 'test',
  degradedModel: 'gpt-4o-mini',
  complexModel: 'gpt-5.6-sol',
  simpleTurnEffort: 'minimal',
  complexTurnEffort: 'low',
  maxOutputTokens: 4096,
  embeddingModel: 'text-embedding-3-large',
  transcribeModel: 'gpt-4o-mini-transcribe',
  visionModel: 'gpt-4o-mini',
};

const user = {
  id: 'user-1',
  displayName: 'Rina',
  timezone: 'Asia/Jakarta',
  plan: 'free',
} as User;

const noUsage = {
  inputTokens: 10,
  outputTokens: 5,
  cachedTokens: 0,
  reasoningTokens: 0,
};

/** Replays a script, and records exactly what the loop sent. */
class ScriptedClient extends ResponsesClient {
  readonly requests: ResponseRequest[] = [];

  constructor(private readonly script: Partial<ResponseResult>[]) {
    super();
  }

  get isConfigured(): boolean {
    return true;
  }

  async create(request: ResponseRequest): Promise<ResponseResult> {
    this.requests.push(structuredClone(request));
    const next =
      this.script[Math.min(this.requests.length - 1, this.script.length - 1)];

    return {
      text: null,
      refusal: null,
      toolCalls: [],
      usage: noUsage,
      ...next,
    };
  }
}

const toolCall = (id: string, args: unknown, name = 'create_item') => ({
  type: 'function_call' as const,
  call_id: id,
  name,
  arguments: JSON.stringify(args),
});

const stubTool = (
  name: string,
  calls: { name: string; args: Record<string, unknown>; allowEventConflict?: boolean }[],
  run: (args: Record<string, unknown>) => Promise<string>,
): AgentTool => ({
  definition: {
    type: 'function',
    name,
    description: '',
    strict: true,
    parameters: {},
  },
  run: async (args, context) => {
    calls.push({ name, args, allowEventConflict: context.allowEventConflict });

    return run(args);
  },
});

const build = (
  script: Partial<ResponseResult>[],
  run: (args: Record<string, unknown>) => Promise<string> = async () =>
    '{"ok":true}',
): {
  agent: AgentService;
  client: ScriptedClient;
  invocations: { name: string; args: Record<string, unknown>; allowEventConflict?: boolean }[];
} => {
  const client = new ScriptedClient(script);
  const invocations: { name: string; args: Record<string, unknown>; allowEventConflict?: boolean }[] = [];
  const tools = [
    'create_item',
    'search_items',
    'complete_item',
    'save_memory',
    'search_files',
  ].map((name) => stubTool(name, invocations, run));

  const agent = new AgentService(
    client,
    tools,
    // Retrieval has its own tests; here it must simply never fire on a capture.
    {
      isConfigured: true,
      retrieve: async () => [],
    } as unknown as MemoriesService,
    { getOrThrow: () => config } as unknown as ConfigService,
  );

  return { agent, client, invocations };
};

const ask = (
  agent: AgentService,
  text: string,
  preference: UserPreference | null = null,
) =>
  agent.respond({
    user,
    preference,
    text,
    now: new Date('2026-09-05T02:00:00Z'),
  });

describe('AgentService', () => {
  it('passes explicit overlap approval to create_item', async () => {
    const { agent, invocations } = build([
      { toolCalls: [toolCall('create', { kind: 'event', title: 'Meeting BOD' })] },
      { text: 'Meeting BOD sudah dibuat.' },
    ]);

    await agent.respond({
      user,
      preference: null,
      text: 'saya menerima risiko jadwalnya, silakan diteruskan',
      now: new Date('2026-09-21T08:05:00Z'),
      history: [
        { role: 'user', content: 'besok meeting sama BOD jam 10 sampai 11' },
        { role: 'assistant', content: '“Meeting BOD” bentrok dengan “Meeting Tim” (10.00–11.00). Tetap buat acaranya?' },
      ],
      conversationState: {
        version: 1,
        at: '2026-09-21T08:04:00Z',
        actions: [{ entity: 'event', operation: 'create', explicitMutation: true }],
        pendingQuestion: null,
        pendingConfirmation: { type: 'event_conflict', tool: 'create_item' },
        successfulMutations: [],
        results: [],
      },
    });

    expect(invocations[0]).toMatchObject({
      name: 'create_item',
      allowEventConflict: true,
    });
  });

  it('does not create an item twice when the user confirms a completed save', async () => {
    const { agent, client, invocations } = build([
      { toolCalls: [toolCall('duplicate', { kind: 'task', title: 'beresin lemari' })] },
    ]);

    const reply = await agent.respond({
      user,
      preference: null,
      text: 'langsung simpan aja',
      now: new Date('2026-09-20T12:33:58.129Z'),
      history: [
        { role: 'user', content: 'masukin tugas beresin lemari' },
        { role: 'assistant', content: 'Udah aku simpan tugas "beresin lemari". Mau aku tambahkan detail lain atau lanjut ke tugas/ingat yang lain?' },
      ],
      conversationState: {
        version: 1,
        at: '2026-09-20T12:32:56.961Z',
        actions: [{ entity: 'task', operation: 'create', explicitMutation: true }],
        pendingQuestion: null,
        successfulMutations: ['create_item'],
        results: [],
      },
    });

    expect(reply).toMatchObject({ text: 'Sudah tersimpan.', model: 'deterministic', toolCalls: 0 });
    expect(client.requests).toHaveLength(0);
    expect(invocations).toHaveLength(0);
  });

  it('asks for the lead when accepting an advance-reminder offer', async () => {
    const { agent, client, invocations } = build([
      { toolCalls: [toolCall('duplicate', { kind: 'reminder', title: 'Bayar air PDAM' })] },
    ]);

    const reply = await agent.respond({
      user,
      preference: null,
      text: "oke'",
      history: [
        { role: 'user', content: 'bayar air kapan?' },
        {
          role: 'assistant',
          content: 'Bayar air PDAM jatuhnya 23 Sep 2026 pukul 08:30 WIB. Mau aku tambahkan pengingatnya agar bunyi sebelum waktunya?',
        },
      ],
    });

    expect(reply).toMatchObject({
      text: 'Mau aku ingetin berapa lama sebelumnya—30 menit atau 1 jam?',
      model: 'deterministic',
      toolCalls: 0,
    });
    expect(client.requests).toHaveLength(0);
    expect(invocations).toHaveLength(0);
  });

  it('abandons an unfinished reminder when the user says it is cancelled', async () => {
    const { agent, client, invocations } = build([
      { text: 'Pengingatnya sudah dihapus.' },
    ]);

    const reply = await agent.respond({
      user,
      preference: null,
      text: 'eh ga jadi deh',
      history: [
        { role: 'user', content: 'ingetin nanti sore telepon dokter' },
        {
          role: 'assistant',
          content: 'Mau aku ingetin telepon dokter jam berapa sore hari ini?',
        },
      ],
    });

    expect(reply).toMatchObject({
      text: 'Oke, nggak jadi. Belum ada yang aku ubah.',
      model: 'deterministic',
      toolCalls: 0,
    });
    expect(client.requests).toHaveLength(0);
    expect(invocations).toHaveLength(0);
  });

  it('asks for the missing clock without calling the model or a tool', async () => {
    const { agent, client, invocations } = build([
      { text: 'Sudah aku simpan untuk besok.' },
    ]);

    const reply = await ask(agent, 'buatin pengingat besok pawai');

    expect(reply).toMatchObject({
      text: 'Jam berapa kamu mau aku ingetin?',
      model: 'deterministic',
      toolCalls: 0,
    });
    expect(client.requests).toHaveLength(0);
    expect(invocations).toHaveLength(0);
  });

  it('applies the selected persona contract to the final reply boundary', async () => {
    const { agent } = build([{ refusal: 'provider refusal' }]);

    const reply = await ask(agent, 'hapus tugas yang ditolak', {
      persona: 'tegas',
    } as UserPreference);

    expect(reply.text).toBe('Maaf, yang itu nggak bisa gue bantu.');
  });

  it('asks whether a 1-12 clock is morning or evening before saving', async () => {
    const { agent, client, invocations } = build([
      { text: 'Jam 8 pagi sudah aku simpan.' },
    ]);

    const reply = await agent.respond({
      user,
      preference: null,
      text: 'jam 8',
      history: [
        { role: 'user', content: 'buatin pengingat besok pawai' },
        {
          role: 'assistant',
          content: 'Jam berapa kamu mau aku ingatkan?',
        },
      ],
    });

    expect(reply).toMatchObject({
      text: 'Jam 8 pagi atau malam?',
      model: 'deterministic',
      toolCalls: 0,
    });
    expect(client.requests).toHaveLength(0);
    expect(invocations).toHaveLength(0);
  });

  it('asks for an event start before calling the model or a tool', async () => {
    const { agent, client, invocations } = build([
      { text: 'Acaranya sudah dibuat.' },
    ]);

    const reply = await ask(agent, 'buat acara besok meeting tim');

    expect(reply).toMatchObject({
      text: 'Acaranya mulai kapan?',
      model: 'deterministic',
      toolCalls: 0,
    });
    expect(client.requests).toHaveLength(0);
    expect(invocations).toHaveLength(0);
  });

  it.each([
    'mau curhat dong',
    'saya baru aja putus cinta',
    'ada saran ga biar aku senang',
  ])('lets lightweight conversation reach the persona model: %s', async (text) => {
    const { agent, client, invocations } = build([
      { text: 'Aku siap mendengarkan.' },
    ]);

    const reply = await ask(agent, text);

    expect(reply).toMatchObject({
      text: 'Aku siap mendengarkan.',
      model: 'gpt-5.6-sol',
      toolCalls: 0,
    });
    expect(client.requests).toHaveLength(1);
    expect(invocations).toHaveLength(0);
  });

  it('still refuses factual lookup outside the product', async () => {
    const { agent, client, invocations } = build([]);
    const reply = await ask(agent, 'siapa presiden negara X sekarang?');

    expect(reply).toMatchObject({
      text: expect.stringContaining('di luar yang aku kerjakan'),
      model: 'deterministic',
      toolCalls: 0,
    });
    expect(client.requests).toHaveLength(0);
    expect(invocations).toHaveLength(0);
  });

  it('answers a greeting in the default close-friend voice', async () => {
    const { agent, client } = build([
      { text: 'Ada yang bisa aku bantu hari ini?' },
    ]);

    const reply = await ask(agent, 'hai');

    expect(reply.text).toContain('pengingat, tugas, acara, catatan');
    expect(reply.text).toContain('cerita sebentar?');
    expect(client.requests).toHaveLength(0);
  });

  it.each(['daftar tugasku apa aja?', 'task hari ini apa?'])(
    'allows task lookup wording and requires a real tool result: %s',
    async (text) => {
      const { agent, client } = build([{ text: 'Tidak ada tugas.' }]);

      await ask(agent, text);

      expect(client.requests).toHaveLength(1);
      expect(client.requests[0].toolChoice).toBe('required');
    },
  );

  it('sends a bare "oke" answering a confirmation question to the model', async () => {
    const { agent, client } = build([{ text: 'Sudah dihapus.' }]);

    const reply = await agent.respond({
      user,
      preference: null,
      text: 'oke',
      history: [
        { role: 'user', content: 'bisa hapus pengingat ga?' },
        {
          role: 'assistant',
          content:
            'Yang ada: • Pengingat — besok jam 9 malam. Mau aku hapus yang ini?',
        },
      ],
    });

    expect(reply.model).not.toBe('deterministic');
    expect(client.requests).toHaveLength(1);
  });

  it('re-queries product data for a natural correction follow-up', async () => {
    const { agent, client } = build([{ text: 'Benar, masih ada satu.' }]);

    await agent.respond({
      user,
      preference: null,
      text: 'bukannya masih ada 1 lagi?',
      history: [
        { role: 'user', content: 'kasih saya semua agenda dong' },
        {
          role: 'assistant',
          content:
            'Agenda aktif kamu:\n• Antar anak — besok jam 7 pagi\n• Meeting — jam 12 siang',
        },
      ],
    });

    expect(client.requests).toHaveLength(1);
    expect(client.requests[0].toolChoice).toBe('required');
  });

  describe('prompt layout', () => {
    it('puts the stable prefix first and the clock last', async () => {
      const { agent, client } = build([{ text: 'oke' }]);

      await ask(agent, 'ingetin besok jam 9 pagi meeting');

      const input = client.requests[0].input;
      expect(input[0]).toMatchObject({ role: 'developer' });
      expect(input[1]).toMatchObject({
        role: 'developer',
        cacheBreakpoint: true,
      });
      expect(contentOf(input.at(-1)!)).toContain('2026-09-05T09:00:00+07:00');
    });

    /**
     * The assertion that actually protects the cache: the prefix must not move
     * when the clock does. Checking it for a date literal would only find the
     * example inside the instructions, which is constant and harmless.
     */
    it('leaves the prefix untouched when only the time changes', async () => {
      const { agent, client } = build([{ text: 'oke' }, { text: 'oke' }]);

      await agent.respond({
        user,
        preference: null,
        text: 'apa agenda hari ini',
        now: new Date('2026-09-05T02:00:00Z'),
      });
      await agent.respond({
        user,
        preference: null,
        text: 'apa agenda hari ini',
        now: new Date('2026-11-30T15:45:00Z'),
      });

      const [first, second] = client.requests;
      expect(contentOf(second.input[0])).toBe(contentOf(first.input[0]));
      expect(contentOf(second.input[1])).toBe(contentOf(first.input[1]));
      expect(contentOf(second.input.at(-1)!)).not.toBe(
        contentOf(first.input.at(-1)!),
      );
    });

    it('keeps the history between the cached prefix and the volatile tail', async () => {
      const { agent, client } = build([{ text: 'oke' }]);

      await agent.respond({
        user,
        preference: null,
        text: 'pengingat yang tadi gimana',
        history: [
          { role: 'user', content: 'halo' },
          { role: 'assistant', content: 'hai' },
        ],
        now: new Date('2026-09-05T02:00:00Z'),
      });

      const input = client.requests[0].input;
      expect(input.map((item) => (item as { role?: string }).role)).toEqual([
        'developer',
        'developer',
        'user',
        'assistant',
        'user',
      ]);
    });

    it('routes a user to a stable cache key', async () => {
      const { agent, client } = build([{ text: 'oke' }]);

      await ask(agent, 'apa agenda saya');

      expect(client.requests[0].promptCacheKey).toBe('user:user-1:id-ID');
    });

    it('uses an isolated English cache prefix for an English user', async () => {
      const { agent, client } = build([{ text: 'Recorded.' }]);

      await agent.respond({
        user: { ...user, locale: 'en-US' } as User,
        preference: null,
        text: 'ingetin besok jam 9 pagi untuk client call',
        now: new Date('2026-09-05T02:00:00Z'),
      });

      expect(client.requests[0].promptCacheKey).toBe('user:user-1:en-US');
      expect(contentOf(client.requests[0].input[0])).toContain(
        'always answer in English',
      );
      expect(contentOf(client.requests[0].input.at(-1)!)).toContain(
        'Current time: Saturday, 5 September 2026, 09:00',
      );
    });
  });

  describe('model routing', () => {
    it('answers a short statement with the same model as a question, thinking less', async () => {
      const { agent, client } = build([{ text: 'oke' }]);

      await ask(agent, 'ingetin besok jam 9 pagi meeting');

      expect(client.requests[0].model).toBe('gpt-5.6-sol');
      expect(client.requests[0].reasoningEffort).toBe('minimal');
      expect(client.requests[0].temperature).toBeUndefined();
    });

    it('sends a question to the reasoning model', async () => {
      const { agent, client } = build([{ text: 'oke' }]);

      await ask(agent, 'minggu lalu aku nyimpen invoice yang mana ya?');

      expect(client.requests[0].model).toBe('gpt-5.6-sol');
      expect(client.requests[0].reasoningEffort).toBe('low');
    });

    /**
     * The screenshot that started this: the same sentence sent five times came
     * back five different ways, because satsy's own trailing "?" flipped the
     * route on alternating turns. One model now answers all of them.
     */
    it('does not change voice when the user resends the same message', async () => {
      const { agent, client } = build([
        { text: 'Jam 8 atau jam 9 malam?' },
        { text: 'Jam 8 atau jam 9 malam?' },
      ]);
      const text = 'ingatkan nanti malem mau nongkrong';

      await ask(agent, text);
      await agent.respond({
        user,
        preference: null,
        text,
        history: [
          { role: 'user', content: text },
          { role: 'assistant', content: 'Jam 8 atau jam 9 malam?' },
        ],
      });

      expect(client.requests.map((request) => request.model)).toEqual([
        'gpt-5.6-sol',
        'gpt-5.6-sol',
      ]);
    });

    /**
     * F11 §5: past the monthly turn budget the reply is knowingly downgraded.
     * It is the only path left that reaches the cheap model, and the only one
     * that pins a temperature — that model defaults to 1.0.
     */
    it('drops to the cheap model only for the fair-use downgrade', async () => {
      const { agent, client } = build([{ text: 'oke' }]);

      await agent.respond({
        user,
        preference: null,
        text: 'ingetin besok jam 9 pagi meeting',
        cheapModel: true,
      });

      expect(client.requests[0].model).toBe('gpt-4o-mini');
      expect(client.requests[0].temperature).toBe(0.2);
    });
  });

  /**
   * People resend a message when it does not look like it landed. Left alone,
   * the model reads its own unanswered question as room to write a new one,
   * and the user watches satsy ask the same thing three different ways.
   */
  describe('an unanswered question', () => {
    const text = 'ingatkan nanti malem mau nongkrong';
    const asked = 'Kamu mau diingatkan jam 8 atau jam 9 malam?';

    it('tells the model it already asked, when the user repeats themselves', async () => {
      const { agent, client } = build([{ text: asked }]);

      await agent.respond({
        user,
        preference: null,
        text,
        history: [
          { role: 'user', content: 'Ingatkan nanti malem, mau nongkrong!' },
          { role: 'assistant', content: asked },
        ],
      });

      const turn = contentOf(client.requests[0].input.at(-1)!);

      expect(turn).toContain('<ulang>');
      expect(turn).toContain(asked);
    });

    it('says nothing when the user actually answered', async () => {
      const { agent, client } = build([{ text: 'oke' }]);

      await agent.respond({
        user,
        preference: null,
        text: 'jam 8 malam aja',
        history: [
          { role: 'user', content: text },
          { role: 'assistant', content: asked },
        ],
      });

      expect(contentOf(client.requests[0].input.at(-1)!)).not.toContain(
        '<ulang>',
      );
    });

    it('says nothing when the previous reply was not a question', async () => {
      const { agent, client } = build([{ text: 'oke' }]);

      await agent.respond({
        user,
        preference: null,
        text,
        history: [
          { role: 'user', content: text },
          { role: 'assistant', content: 'Sudah aku simpan.' },
        ],
      });

      expect(contentOf(client.requests[0].input.at(-1)!)).not.toContain(
        '<ulang>',
      );
    });
  });

  describe('the tool loop', () => {
    it('runs the tool, feeds the result back, and answers', async () => {
      const { agent, client, invocations } = build([
        { toolCalls: [toolCall('c1', { kind: 'reminder', title: 'meeting' })] },
        { text: 'Oke, besok jam 9 aku ingetin meeting.' },
      ]);

      const reply = await ask(agent, 'ingetin besok jam 9 pagi meeting');

      expect(invocations[0]).toMatchObject({
        name: 'create_item',
        args: { kind: 'reminder', title: 'meeting' },
      });
      expect(reply.text).toBe('Oke, besok jam 9 aku ingetin meeting.');
      expect(reply.toolCalls).toBe(1);
      expect(client.requests[0].toolChoice).toBe('required');
      expect(client.requests[1].toolChoice).toBeUndefined();

      // The second request carries the call and its result, matched by call_id.
      const second = client.requests[1].input;
      expect(second.at(-2)).toMatchObject({
        type: 'function_call',
        call_id: 'c1',
      });
      expect(second.at(-1)).toMatchObject({
        type: 'function_call_output',
        call_id: 'c1',
      });
    });

    it('runs parallel calls together and returns every result', async () => {
      const { agent, client, invocations } = build([
        {
          toolCalls: [
            toolCall('c1', { kind: 'reminder', title: 'a' }),
            toolCall('c2', { kind: 'task', title: 'b' }),
          ],
        },
        { text: 'dua-duanya udah.' },
      ]);

      await ask(agent, 'ingetin a dan catat b');

      expect(invocations).toHaveLength(2);
      const outputs = client.requests[1].input.filter(
        (item) => (item as { type?: string }).type === 'function_call_output',
      );
      expect(
        outputs.map((item) => (item as { call_id: string }).call_id),
      ).toEqual(['c1', 'c2']);
    });

    /** §5: a failed tool still returns an output, or the model replies strangely. */
    it('passes an unclassified tool failure back to the model', async () => {
      const { agent, client } = build(
        [
          { toolCalls: [toolCall('c1', { kind: 'reminder', title: 'x' })] },
          { text: 'Gagal menyimpan.' },
        ],
        async () =>
          JSON.stringify({
            ok: false,
            reason: 'Format waktunya nggak kebaca.',
          }),
      );

      const reply = await ask(agent, 'ingetin sesuatu');

      expect(reply.text).toBe('Gagal menyimpan.');
      expect(client.requests[1].input.at(-1)).toMatchObject({
        type: 'function_call_output',
        output: expect.stringContaining('Format waktunya nggak kebaca.'),
      });
    });

    it('returns a missing-time refusal directly instead of trusting a false model confirmation', async () => {
      const reason = 'Jam berapa pengingatnya?';
      const { agent, client } = build(
        [
          { toolCalls: [toolCall('c1', { kind: 'reminder', title: 'x' })] },
          { text: 'Sudah aku simpan.' },
        ],
        async () =>
          JSON.stringify({ ok: false, code: 'reminder_time_required', reason }),
      );

      const reply = await ask(agent, 'ingetin sesuatu');

      expect(reply.text).toBe(reason);
      expect(reply.toolCalls).toBe(1);
      expect(client.requests).toHaveLength(1);
    });

    it('returns an event-overlap question before any success reply', async () => {
      const reason = '“Meeting BOD” bentrok dengan “Meeting Tim” (10.00–11.00). Tetap buat acaranya?';
      const { agent, client } = build(
        [
          { toolCalls: [toolCall('c1', { kind: 'event', title: 'Meeting BOD' })] },
          { text: 'Meeting BOD sudah dibuat.' },
        ],
        async () => JSON.stringify({
          ok: false,
          code: 'event_conflict_confirmation_required',
          reason,
        }),
      );

      const reply = await ask(agent, 'besok meeting BOD jam 10 sampai 11');

      expect(reply.text).toBe(reason);
      expect(reply.toolCalls).toBe(1);
      expect(client.requests).toHaveLength(1);
    });

    it('reports unreadable arguments instead of crashing', async () => {
      const { agent, client } = build([
        {
          toolCalls: [
            {
              type: 'function_call',
              call_id: 'c1',
              name: 'create_item',
              arguments: 'not json',
            },
          ],
        },
        { text: 'ada yang salah.' },
      ]);

      await ask(agent, 'buat tugas apa pun');

      expect(client.requests[1].input.at(-1)).toMatchObject({
        output: expect.stringContaining('tidak bisa dibaca'),
      });
    });

    it('names an unknown tool rather than failing silently', async () => {
      const { agent, client } = build([
        {
          toolCalls: [
            {
              type: 'function_call',
              call_id: 'c1',
              name: 'delete_everything',
              arguments: '{}',
            },
          ],
        },
        { text: 'nggak bisa.' },
      ]);

      await ask(agent, 'hapus semua');

      expect(client.requests[1].input.at(-1)).toMatchObject({
        output: expect.stringContaining('delete_everything'),
      });
    });

    /** A runaway loop is the fastest way to spend one user's whole budget (§5). */
    it('stops at the turn limit and still answers', async () => {
      const { agent, client } = build([
        { toolCalls: [toolCall('c1', { kind: 'task', title: 'lagi' })] },
      ]);

      const reply = await ask(agent, 'lanjutkan tugas');

      expect(client.requests).toHaveLength(MAX_TOOL_TURNS);
      expect(reply.text).toContain('belum kelar');
    });
  });

  describe('when the model will not answer', () => {
    /** §2: a refusal is an output item; reading text blindly leaves satsy silent. */
    it('answers neutrally on a refusal', async () => {
      const { agent } = build([{ refusal: 'I cannot help with that.' }]);

      const reply = await ask(agent, 'hapus tugas yang ditolak');

      expect(reply.text).toBe('Maaf, yang itu nggak bisa aku bantu.');
      expect(reply.text).not.toContain('cannot help');
    });

    it('never goes quiet on an empty answer', async () => {
      const { agent } = build([{ text: '   ' }]);

      expect((await ask(agent, 'halo')).text.length).toBeGreaterThan(0);
    });

    it('uses English refusal and empty fallbacks for an English user', async () => {
      const refused = build([{ refusal: 'provider refusal' }]).agent;
      const empty = build([{ text: '   ' }]).agent;
      const englishUser = { ...user, locale: 'en-US' } as User;

      const refusedReply = await refused.respond({
        user: englishUser,
        preference: null,
        text: 'delete that task',
      });
      const emptyReply = await empty.respond({
        user: englishUser,
        preference: null,
        text: 'show my agenda',
      });

      expect(refusedReply.text).toBe("Sorry, I can't help with that.");
      expect(emptyReply.text).toBe(
        "I didn't catch that. Could you say it another way?",
      );
    });
  });

  it('adds up the usage across every turn of the loop', async () => {
    const { agent } = build([
      { toolCalls: [toolCall('c1', { kind: 'task', title: 'a' })] },
      { text: 'oke' },
    ]);

    const reply = await ask(agent, 'catat a');

    expect(reply.usage.inputTokens).toBe(20);
    expect(reply.usage.outputTokens).toBe(10);
  });
});

function contentOf(input: ResponseInput): string {
  return (input as { content?: string }).content ?? '';
}

describe('durable file replies', () => {
  it('keeps the correct stored-file acknowledgement for a captionless receipt', async () => {
    const expected =
      'File sudah tersimpan. Ini struk BreadTalk dengan total Rp43.500. Mau aku catat sebagai pengeluaran?';
    const client = new ScriptedClient([]);
    const tool = stubTool('search_files', [], async () =>
      JSON.stringify({
        ok: true,
        files: [
          {
            id: 'file-1',
            filename: 'image.jpg',
            detectedType: 'receipt',
            description: 'Struk BreadTalk dengan total Rp43.500.',
          },
        ],
      }),
    );
    const agent = new AgentService(
      client,
      [tool],
      { isConfigured: false } as MemoriesService,
      {
        getOrThrow: () => ({
          ...config,
          routerMode: 'enforce',
          routerPercent: 100,
        }),
      } as unknown as ConfigService,
    );

    const reply = await ask(
      agent,
      '<isi-lampiran nama="image.jpg" jenis="receipt" deskripsi="Ini struk BreadTalk dengan total Rp43.500.">\nTotal: 43,500\n</isi-lampiran>',
    );

    expect(reply.text).toBe(expected);
    expect(reply.model).toBe('deterministic');
    expect(client.requests).toHaveLength(0);
  });

  it('persists deduplicated file ids in the reply without exposing storage URLs', async () => {
    const client = new ScriptedClient([
      { toolCalls: [toolCall('c1', {})] },
      { text: 'Ini filenya.' },
    ]);
    const tool: AgentTool = {
      definition: {
        type: 'function',
        name: 'create_item',
        description: '',
        strict: true,
        parameters: {},
      },
      run: async (_args, context) => {
        context.attachFile!('file-id');
        context.attachFile!('file-id');
        return '{"ok":true,"delivery":"attachment"}';
      },
    };
    const agent = new AgentService(
      client,
      [tool],
      { isConfigured: false } as MemoriesService,
      { getOrThrow: () => config } as unknown as ConfigService,
    );
    const reply = await agent.respond({
      user,
      preference: null,
      text: 'kirim file',
      fileDelivery: true,
    });
    expect(JSON.parse(JSON.stringify(reply))).toMatchObject({
      text: 'Ini filenya.',
      attachmentIds: ['file-id'],
    });
  });
});
