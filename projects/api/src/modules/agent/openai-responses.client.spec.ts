import { vi } from 'vitest';
import { OpenAiResponsesClient, toApiInput } from './openai-responses.client.js';

/**
 * The one thing no other test can catch: everything else in this codebase
 * drives the agent through a fake client, so a field that only the real API
 * would reject reaches production unseen. Twice now — first as an invented
 * `prompt_cache_breakpoint` on the wrong level, then as the internal flag
 * itself, both answered with `400 Unknown parameter`.
 */
describe('What actually goes to OpenAI', () => {
  it('keeps the prefix marker off the wire, and the content on it', () => {
    expect(
      toApiInput({
        role: 'developer',
        content: 'PROFIL PENGGUNA',
        cacheBreakpoint: true,
      }),
    ).toEqual({ role: 'developer', content: 'PROFIL PENGGUNA' });
  });

  it('never lets a key the API does not know through', () => {
    const items = [
      { role: 'developer', content: 'instruksi' },
      { role: 'developer', content: 'profil', cacheBreakpoint: true },
      { role: 'user', content: 'ingetin besok jam 9' },
      {
        type: 'function_call',
        call_id: 'c1',
        name: 'create_item',
        arguments: '{}',
      },
      { type: 'function_call_output', call_id: 'c1', output: '{"ok":true}' },
    ];
    const allowed = new Set([
      'role',
      'content',
      'type',
      'call_id',
      'name',
      'arguments',
      'output',
    ]);

    for (const item of items) {
      for (const key of Object.keys(toApiInput(item) as object)) {
        expect(allowed).toContain(key);
      }
    }
  });

  it('passes anything without the flag through untouched', () => {
    const item = { role: 'user', content: 'halo' };

    expect(toApiInput(item)).toBe(item);
  });
});

describe('Kie fallback to OpenAI', () => {
  const request = {
    model: 'gpt-5.6-luna',
    input: [{ role: 'user', content: 'halo' }],
    tools: [],
    maxOutputTokens: 100,
  } as never;
  const reply = { output: [{ type: 'message', content: [{ type: 'output_text', text: 'hai' }] }] };

  function build(kieFallbackOpenai?: boolean) {
    const config = {
      getOrThrow: () => ({ provider: 'kie', apiKey: 'sk', kieApiKey: 'kie', kieFallbackOpenai }),
    };
    const client = new OpenAiResponsesClient(config as never);
    const kie = vi.fn().mockRejectedValue(new Error('502 Bad Gateway'));
    const openai = vi.fn().mockResolvedValue(reply);
    Object.assign(client as never, {
      kieClient: { responses: { create: kie } },
      client: { responses: { create: openai } },
    });
    return { client, kie, openai };
  }

  it('answers from OpenAI when Kie fails', async () => {
    const { client, kie, openai } = build();

    await expect(client.create(request)).resolves.toMatchObject({ text: 'hai' });
    expect(kie).toHaveBeenCalledTimes(1);
    expect(openai.mock.calls[0][0]).toMatchObject({ model: 'gpt-5.6-luna' });
  });

  it('surfaces the Kie error when the fallback is off', async () => {
    const { client, openai } = build(false);

    await expect(client.create(request)).rejects.toThrow('502');
    expect(openai).not.toHaveBeenCalled();
  });

  it('does not retry a request the caller already aborted', async () => {
    const { client, openai } = build();
    const controller = new AbortController();
    controller.abort();

    await expect(
      client.create({ ...(request as object), signal: controller.signal } as never),
    ).rejects.toThrow();
    expect(openai).not.toHaveBeenCalled();
  });
});
