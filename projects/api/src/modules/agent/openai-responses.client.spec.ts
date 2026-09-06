import { toApiInput } from './openai-responses.client.js';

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
