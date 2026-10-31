import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { resolve, join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { afterEach, expect, test } from 'vitest';

const runner = resolve('scripts/dev.mjs');
const fixtures: { root: string; child: ChildProcessWithoutNullStreams }[] = [];

async function fixture(compiler: string, args = ['api']) {
  const root = await mkdtemp(join(tmpdir(), 'satsy-dev-test-'));
  await mkdir(join(root, 'node_modules/@nestjs/cli/bin'), { recursive: true });
  await writeFile(join(root, 'node_modules/@nestjs/cli/bin/nest.js'), compiler);
  const child = spawn(process.execPath, [runner, ...args], { cwd: root });
  fixtures.push({ root, child });
  const output = { text: '' };
  child.stdout.on('data', (chunk) => {
    output.text += chunk;
  });
  child.stderr.on('data', (chunk) => {
    output.text += chunk;
  });
  return { root, child, output };
}

async function until(check: () => boolean) {
  const deadline = Date.now() + 8000;
  while (!check()) {
    if (Date.now() > deadline)
      throw new Error('Timed out waiting for dev runner');
    await delay(20);
  }
}

afterEach(async () => {
  for (const { root, child } of fixtures.splice(0)) {
    if (child.exitCode === null) child.kill('SIGINT');
    await until(() => child.exitCode !== null);
    await rm(root, { recursive: true, force: true });
  }
});

test('waits for complete compilation, starts once, and shuts down compiler and worker', async () => {
  const { root, child, output } = await fixture(`
    const fs = require('node:fs');
    fs.mkdirSync('dist', { recursive: true });
    console.log('COMPILER_WAITING');
    const timer = setInterval(() => {
      if (!fs.existsSync('release-build')) return;
      clearInterval(timer);
      fs.writeFileSync('dist/main.js', \`console.log('API_STARTED');
        process.on('SIGINT', () => { console.log('API_STOPPED'); process.exit(0); });
        setInterval(() => {}, 1000);\`);
      process.stdout.write('Found 0 errors. Watch');
      setTimeout(() => {
        console.log('ing for file changes.');
        console.log('Found 0 errors. Watching for file changes.');
        setInterval(() => {}, 1000);
      }, 20);
    }, 20);
    process.on('SIGINT', () => { console.log('COMPILER_STOPPED'); process.exit(0); });
  `);
  await until(() => output.text.includes('COMPILER_WAITING'));
  expect(output.text).not.toContain('API_STARTED');
  await writeFile(join(root, 'release-build'), 'ready');
  await until(() => output.text.includes('API_STARTED'));
  expect(output.text.match(/API_STARTED/g)).toHaveLength(1);
  expect(output.text).not.toContain('MODULE_NOT_FOUND');
  child.kill('SIGINT');
  await until(() => child.exitCode !== null);
  expect(output.text).toContain('API_STOPPED');
  expect(output.text).toContain('COMPILER_STOPPED');
  expect(child.exitCode).toBe(0);
});

test('propagates a failed compiler exit without starting workers', async () => {
  const { child, output } = await fixture(
    "console.error('COMPILE_FAILED'); process.exit(2);",
  );
  await until(() => child.exitCode !== null);
  expect(child.exitCode).toBe(2);
  expect(output.text).toContain('COMPILE_FAILED');
  expect(output.text).not.toContain('the REST API');
});

test('rejects an unknown process before starting the compiler', async () => {
  const { child, output } = await fixture("console.log('COMPILER_STARTED');", [
    'unknown',
  ]);
  await until(() => child.exitCode !== null);
  expect(child.exitCode).toBe(1);
  expect(output.text).toContain('No such process: unknown');
  expect(output.text).not.toContain('COMPILER_STARTED');
});
