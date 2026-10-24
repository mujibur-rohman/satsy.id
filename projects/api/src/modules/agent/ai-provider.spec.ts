import { ConfigService } from '@nestjs/config';
import { OpenAiResponsesClient } from './openai-responses.client.js';
import type { ResponseRequest } from './responses-client.js';
import { validateEnv } from '../../config/env.validation.js';

const { official, kie, constructors } = vi.hoisted(() => ({ official: vi.fn(), kie: vi.fn(), constructors: vi.fn() }));
vi.mock('openai', () => ({ default: class {
  responses: { create: typeof official };
  constructor(options: { baseURL?: string }) {
    constructors(options);
    this.responses = { create: options.baseURL ? kie : official };
  }
} }));
const request: ResponseRequest = {
  model: 'gpt-5.6-luna', input: [
    { role: 'developer', content: 'profile', cacheBreakpoint: true },
    { role: 'user', content: 'remember this' },
    { type: 'function_call', call_id: 'c1', name: 'save', arguments: '{}' },
    { type: 'function_call_output', call_id: 'c1', output: '{"ok":true}' },
  ],
  tools: [{ type: 'function', name: 'save', description: 'Save', strict: true, parameters: { type: 'object', properties: {} } }],
  maxOutputTokens: 4096, promptCacheKey: 'private', reasoningEffort: 'low',
};
const call = { type: 'function_call', call_id: 'c2', name: 'save', arguments: '{}' };
function client(provider = 'kie', kieApiKey = 'kie-test', kieFallbackOpenai?: boolean) {
  return new OpenAiResponsesClient(new ConfigService({ agent: { provider, apiKey: 'official-test', kieApiKey, kieFallbackOpenai } }));
}
beforeEach(() => {
  vi.clearAllMocks();
  const response = { output: [{ type: 'message', content: [{ type: 'output_text', text: 'OK' }] }], usage: { input_tokens: 20, output_tokens: 5 } };
  official.mockResolvedValue(response);
  kie.mockResolvedValue(response);
});
describe('provider connectors', () => {
  it('isolates credentials and sends only documented Kie fields', async () => {
    const signal = new AbortController().signal;
    const result = await client().create({ ...request, signal, timeoutMs: 5000 });
    expect(constructors.mock.calls).toEqual([[{ apiKey: 'official-test' }], [{ apiKey: 'kie-test', baseURL: 'https://api.kie.ai/codex/v1', timeout: 60_000, maxRetries: 0 }]]);
    expect(kie).toHaveBeenCalledWith({
      model: 'gpt-5-6-luna', stream: false,
      input: [{ role: 'developer', content: 'profile' }, ...request.input.slice(1)],
      tools: [{ type: 'function', name: 'save', description: 'Save', parameters: request.tools[0].parameters }],
      tool_choice: 'auto', reasoning: { effort: 'low' },
    }, { signal, timeout: 5000, maxRetries: 0 });
    expect(official).not.toHaveBeenCalled();
    expect(result.text).toBe('OK');
    expect(result.usage).toEqual({ inputTokens: 20, outputTokens: 5, cachedTokens: 0, reasoningTokens: 0 });
  });
  it('preserves official requests', async () => {
    await client('openai').create(request);
    expect(official.mock.calls[0][0]).toMatchObject({ model: request.model, max_output_tokens: 4096, prompt_cache_key: 'private', tools: request.tools });
    expect(kie).not.toHaveBeenCalled();
  });
  it('maps Sol and omits tool choice without tools', async () => {
    await client().create({ ...request, model: 'gpt-5.6-sol', tools: [] });
    expect(kie.mock.calls[0][0].model).toBe('gpt-5-6-sol');
    expect(kie.mock.calls[0][0]).not.toHaveProperty('tool_choice');
  });
  it('uses official OpenAI for auxiliary models', async () => {
    await client().create({ ...request, model: 'gpt-4o-mini', reasoningEffort: undefined });
    expect(official).toHaveBeenCalledOnce();
    expect(kie).not.toHaveBeenCalled();
  });
  it('preserves tool calls and cache/reasoning usage', async () => {
    kie.mockResolvedValue({ output: [call], usage: { input_tokens_details: { cached_tokens: 12 }, output_tokens_details: { reasoning_tokens: 3 } } });
    const result = await client().create({ ...request, toolChoice: 'required' });
    expect(result.toolCalls).toEqual([call]);
    expect(result.usage.cachedTokens).toBe(12);
    expect(result.usage.reasoningTokens).toBe(3);
  });
  it('forwards a required tool choice to Kie', async () => {
    kie.mockResolvedValue({ output: [call] });
    await client().create({ ...request, toolChoice: 'required' });
    expect(kie.mock.calls[0][0].tool_choice).toBe('required');
  });
  it('rejects prose when an action requires a tool and fallback is disabled', async () => {
    await expect(client('kie', 'kie-test', false).create({ ...request, toolChoice: 'required' })).rejects.toThrow('required tool call');
    expect(official).not.toHaveBeenCalled();
  });
  it('rejects multiple calls when only one is allowed and fallback is disabled', async () => {
    kie.mockResolvedValue({ output: [call, { ...call, call_id: 'c3' }] });
    await expect(client('kie', 'kie-test', false).create({ ...request, parallelToolCalls: false })).rejects.toThrow('multiple tool calls');
    expect(official).not.toHaveBeenCalled();
  });
  it('preserves refusals', async () => {
    kie.mockResolvedValue({ output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'Cannot help' }] }] });
    expect((await client().create({ ...request, toolChoice: 'required' })).refusal).toBe('Cannot help');
  });
  it('rejects a missing Kie key when fallback is disabled', async () => {
    const adapter = client('kie', '', false);
    expect(adapter.isConfigured).toBe(false);
    await expect(adapter.create(request)).rejects.toThrow();
    expect(official).not.toHaveBeenCalled();
    expect(kie).not.toHaveBeenCalled();
  });
  it('propagates provider errors without switching providers when fallback is disabled', async () => {
    kie.mockRejectedValue(new Error('rate limited'));
    await expect(client('kie', 'kie-test', false).create(request)).rejects.toThrow('rate limited');
    expect(official).not.toHaveBeenCalled();
  });
});
const baseEnv = { DATABASE_URL: 'postgres://localhost/test', REDIS_URL: 'redis://localhost', SESSION_SECRET: 'a'.repeat(32) };
describe('provider configuration', () => {
  it('defaults to OpenAI', () => { expect(validateEnv(baseEnv).AGENT_AI_PROVIDER).toBe('openai'); });
  it('accepts Kie and Luna', () => {
    expect(validateEnv({ ...baseEnv, AGENT_AI_PROVIDER: 'kie', KIE_API_KEY: 'test', OPENAI_MODEL_COMPLEX: 'gpt-5.6-luna' }).AGENT_AI_PROVIDER).toBe('kie');
  });
  it.each([
    { AGENT_AI_PROVIDER: 'typo' }, { AGENT_AI_PROVIDER: 'kie' },
    { AGENT_AI_PROVIDER: 'kie', KIE_API_KEY: 'test', OPENAI_MODEL_COMPLEX: 'gpt-4o-mini' },
    { AGENT_AI_PROVIDER: 'kie', KIE_API_KEY: 'test', OPENAI_EFFORT_SIMPLE: 'minimal' },
  ])('rejects invalid configuration %j', (overrides) => {
    expect(() => validateEnv({ ...baseEnv, ...overrides })).toThrow('Invalid environment');
  });
});
