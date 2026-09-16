import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const CONTROLLERS = join(
  dirname(fileURLToPath(import.meta.url)),
  '..',
  'controllers',
);

/**
 * The one test that has to exist.
 *
 * `SessionGuard` is global, so a new admin controller that forgets
 * `@AdminOnly()` does not fail loudly — it either 401s on a session cookie
 * nobody has, or, if someone reaches for `@Public()` to fix that, it serves
 * every user's metadata to anyone who can reach the port. Neither shows up in
 * a code review of a file that looks like all the others.
 *
 * The login route is the deliberate exception: it is where the key is first
 * presented, so it cannot sit behind the guard that checks the key. It does
 * the same comparison itself, under a rate limit.
 */
const UNGUARDED_BY_DESIGN = new Set(['AdminAuthController']);

describe('admin controllers', () => {
  it('declares every controller with @AdminOnly()', async () => {
    const files = (await readdir(CONTROLLERS)).filter((name) =>
      name.endsWith('.controller.ts'),
    );

    expect(files.length).toBeGreaterThan(0);

    const offenders: string[] = [];

    for (const file of files) {
      const source = await readFile(join(CONTROLLERS, file), 'utf8');

      // Controllers are grouped several to a file, so this walks declarations
      // rather than files, and checks the decorator block above each one.
      for (const match of source.matchAll(/export class (\w+Controller)\b/g)) {
        const name = match[1];

        if (UNGUARDED_BY_DESIGN.has(name)) continue;

        const decorators = source.slice(
          Math.max(0, match.index - 400),
          match.index,
        );

        if (!decorators.includes('@AdminOnly()')) {
          offenders.push(`${file}:${name}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it('routes every admin controller under the /admin prefix', async () => {
    const files = (await readdir(CONTROLLERS)).filter((name) =>
      name.endsWith('.controller.ts'),
    );

    for (const file of files) {
      const source = await readFile(join(CONTROLLERS, file), 'utf8');

      for (const [, path] of source.matchAll(/@Controller\('([^']+)'\)/g)) {
        expect(path.startsWith('admin/'), `${file}: ${path}`).toBe(true);
      }
    }
  });
});
