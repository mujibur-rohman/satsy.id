/**
 * Runs all five satsy processes at once, for local development.
 *
 * They stay five separate processes: that separation is what makes "receiving
 * a Telegram message" belong to exactly one of them (02-arsitektur-teknis.md
 * §2), and two gateways at once is a 409 from Telegram. All this file saves is
 * the number of terminals.
 *
 * One compiler rather than five. A `nest start --watch` per process means five
 * TypeScript compilers watching the same files; here a single
 * `nest build --watch` writes to `dist/`, and each process is a `node --watch`
 * that reloads what it finds there.
 *
 *   npm run dev              # everything
 *   npm run dev api gateway  # only what the work at hand needs
 */
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const ESC = String.fromCharCode(27) + '[';
const paint = (color, text) => `${ESC}${color}m${text}${ESC}0m`;

const PROCESSES = {
  api: { entry: 'main', color: 36, about: 'the REST API on :3100' },
  gateway: {
    entry: 'gateway',
    color: 33,
    about: 'receives Telegram and WAHA webhooks on :3101',
  },
  agent: { entry: 'agent-worker', color: 35, about: 'answers conversations' },
  ingest: {
    entry: 'ingest-worker',
    color: 32,
    about: 'reads voice notes, photos, PDFs and links',
  },
  scheduler: { entry: 'scheduler', color: 34, about: 'fires reminders' },
};

const asked = process.argv.slice(2);
const unknown = asked.filter((name) => !(name in PROCESSES));

if (unknown.length > 0) {
  console.error(`No such process: ${unknown.join(', ')}`);
  console.error(`Pick from: ${Object.keys(PROCESSES).join(', ')}`);
  process.exit(1);
}

const selected = asked.length > 0 ? asked : Object.keys(PROCESSES);
const children = [];
let stopping = false;
let processesStarted = false;

/** Names every line, because five outputs arrive as one stream. */
function prefixed(name, color, stream, target, onLine) {
  let rest = '';

  stream.on('data', (chunk) => {
    const lines = (rest + chunk).split('\n');
    rest = lines.pop() ?? '';

    for (const line of lines) {
      target.write(`${paint(color, name.padEnd(9))} ${line}\n`);
      onLine?.(line);
    }
  });
}

function start(command, args, name, color, onLine) {
  // Its own process group, so shutting down can take the grandchildren with
  // it. `node --watch` is a supervisor that spawns the real process, and it
  // does not pass a signal on — without this, Ctrl+C leaves a gateway still
  // polling Telegram, and the next run collides with it for a 409.
  const child = spawn(command, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
  });

  prefixed(name, color, child.stdout, process.stdout, onLine);
  prefixed(name, color, child.stderr, process.stderr);
  child.on('exit', (code) => {
    if (stopping) return;

    // One process dying is no reason to kill the rest: a gateway that falls
    // over on a bad token must not take down the API somebody is using.
    console.log(`${paint(color, name.padEnd(9))} stopped (${code})`);
    if (name === 'build' && !processesStarted) process.exit(code || 1);
  });
  child.on('error', (error) => {
    console.error(`${name}: ${error.message}`);
    process.exitCode = 1;
  });
  children.push(child);

  return child;
}

/** Kills a whole group, and does not mind one that is already gone. */
function stop(child, signal) {
  try {
    process.kill(-child.pid, signal);
  } catch {
    try {
      child.kill(signal);
    } catch {
      // Already dead. Nothing to do, and nothing to say about it.
    }
  }
}

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (stopping) return;

    stopping = true;

    for (const child of children) stop(child, signal);

    // A short grace period, then insist. Exiting straight away is what left
    // orphans behind: the parent was gone before anything had acted on the
    // signal.
    setTimeout(() => {
      for (const child of children) stop(child, 'SIGKILL');
      process.exit(0);
    }, 2000).unref();
  });
}

// Every child gone means the work here is done, however it ended.
setInterval(() => {
  if (stopping && children.every((child) => child.exitCode !== null)) {
    process.exit(0);
  }
}, 200).unref();

// Watch mode deletes dist on startup (deleteOutDir). Starting it after a
// separate build races with the workers loading those same files. Let the
// single compiler finish its first successful build before starting workers.
console.log(
  'Building in watch mode; waiting for the first successful compile…',
);
start(
  process.execPath,
  [
    resolve('node_modules/@nestjs/cli/bin/nest.js'),
    'build',
    '--watch',
    '--preserveWatchOutput',
  ],
  'build',
  90,
  (line) => {
    if (
      stopping ||
      processesStarted ||
      !/Found 0 errors\. Watching for file changes\./.test(line)
    )
      return;
    processesStarted = true;

    for (const name of selected) {
      const { entry, color, about } = PROCESSES[name];
      console.log(`${paint(color, name.padEnd(9))} ${about}`);
      start(
        process.execPath,
        ['--watch', '--env-file-if-exists=.env', `dist/${entry}.js`],
        name,
        color,
      );
    }
  },
);
