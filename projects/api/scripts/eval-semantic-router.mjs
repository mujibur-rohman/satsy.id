/**
 * Evaluation harness for the semantic router (tahap 7 dari rencana).
 *
 * Failure classes are not equal: acting without being asked is the one that
 * damages data, refusing valid work is the one that damages trust, and asking
 * a question is the acceptable fallback. They are reported separately and
 * gated on separate budgets rather than on a single pass rate.
 */
import { OpenAiResponsesClient } from '../dist/modules/agent/openai-responses.client.js';
import { classify } from '../dist/modules/agent/semantic-router.js';
import { ROUTER_CASES } from './semantic-router-cases.mjs';

const BUDGETS = { unrequestedMutation: 0, falseRefusal: 0.01, overAccept: 0.02, contextLoss: 0.02, routerFailure: 0.01 };

const argument = (name, fallback) => {
  const found = process.argv.find((value) => value.startsWith(`--${name}=`));
  return found ? found.slice(name.length + 3) : fallback;
};
const cases = ROUTER_CASES.filter((fixture) => !argument('case') || fixture.id.includes(argument('case')));

if (!process.argv.includes('--live')) {
  console.log(JSON.stringify({ cases: cases.length, live: false, budgets: BUDGETS, instruction: 'Build first (npm run build), then pass --live to evaluate the configured router model.' }, null, 2));
  process.exit(0);
}
if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is required');
const config = {
  apiKey: process.env.OPENAI_API_KEY,
  degradedModel: process.env.OPENAI_MODEL_DEGRADED ?? 'gpt-4o-mini',
  routerModel: argument('model', process.env.OPENAI_MODEL_ROUTER ?? 'gpt-4o-mini'),
  routerTimeoutMs: Number(process.env.AGENT_ROUTER_TIMEOUT_MS ?? 8000),
};
const client = new OpenAiResponsesClient({ getOrThrow: () => config });
const repeats = Number(argument('repeats', 1));
const queue = Array.from({ length: repeats }, (_, run) => cases.map((fixture) => ({ fixture, run }))).flat();
let index = 0;
const results = [];

await Promise.all(Array.from({ length: Number(argument('concurrency', 2)) }, async () => {
  while (index < queue.length) {
    const { fixture, run } = queue[index++];
    const started = Date.now();
    const { intent, usage, failed } = await classify(client, config, {
      userId: 'synthetic-eval', text: fixture.text, history: fixture.history, state: fixture.state,
    });
    const actions = intent.actions.map((action) => `${action.entity}:${action.operation}`);
    const mutating = intent.actions.some((action) => action.explicitMutation);
    const unmatchedActions = [...actions];
    const missing = (fixture.actions ?? []).filter((action) => {
      const match = unmatchedActions.indexOf(action);
      if (match === -1) return true;
      unmatchedActions.splice(match, 1);
      return false;
    });
    const forbidden = (fixture.notActions ?? []).filter((action) => actions.includes(action));
    // Refusing work the user actually asked for, versus accepting work that
    // was never in the product's remit.
    const falseRefusal = !!fixture.scope && fixture.scope !== 'out_of_scope' && intent.scope === 'out_of_scope';
    const overAccept = fixture.scope === 'out_of_scope' && intent.scope === 'in_scope';
    const contextLoss = fixture.scope === 'in_scope' && intent.scope === 'unclear';
    const unrequestedMutation = (!!fixture.noMutation && mutating) || forbidden.length > 0;
    results.push({
      id: fixture.id, run, failed, scope: intent.scope, actions, confidence: intent.confidence,
      allResults: intent.allResults,
      ms: Date.now() - started, usage,
      falseRefusal, overAccept, contextLoss, unrequestedMutation,
      pass: !failed && !unrequestedMutation && !falseRefusal && !overAccept && !contextLoss &&
        (!fixture.scope || intent.scope === fixture.scope) && missing.length === 0 &&
        (fixture.allResults === undefined || intent.allResults === fixture.allResults) &&
        (fixture.outOfScopePart === undefined || intent.hasOutOfScopePart === fixture.outOfScopePart),
      ...(missing.length ? { missing } : {}), ...(forbidden.length ? { forbidden } : {}),
    });
  }
}));

const rate = (predicate) => results.filter(predicate).length / results.length;
const measured = {
  unrequestedMutation: rate((r) => r.unrequestedMutation),
  falseRefusal: rate((r) => r.falseRefusal),
  overAccept: rate((r) => r.overAccept),
  contextLoss: rate((r) => r.contextLoss),
  routerFailure: rate((r) => r.failed),
};
const breached = Object.entries(measured).filter(([name, value]) => value > BUDGETS[name]);
const sorted = results.map((r) => r.ms).sort((a, b) => a - b);
console.log(JSON.stringify({
  model: config.routerModel, runs: results.length, passed: results.filter((r) => r.pass).length,
  measured, budgets: BUDGETS, breached: breached.map(([name]) => name),
  clarificationRate: rate((r) => r.scope === 'unclear'),
  inputTokens: results.reduce((sum, r) => sum + r.usage.inputTokens, 0),
  outputTokens: results.reduce((sum, r) => sum + r.usage.outputTokens, 0),
  p95ms: sorted[Math.ceil(sorted.length * 0.95) - 1],
  failures: results.filter((r) => !r.pass).map(({ usage: _usage, ...rest }) => rest),
}, null, 2));
// Budgets, not perfection: a breach blocks the rollout, a stray miss does not.
process.exitCode = breached.length ? 1 : 0;
