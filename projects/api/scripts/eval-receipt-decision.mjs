/**
 * Live evaluation of the AI receipt decision. Build first, then run:
 * node --env-file=.env scripts/eval-receipt-decision.mjs --live
 */
import { OpenAiResponsesClient } from '../dist/modules/agent/openai-responses.client.js';
import { classifyReceipt } from '../dist/modules/agent/receipt-decision.js';
import { RECEIPT_CASES, RECEIPT_NOW, receiptMismatches } from './receipt-decision-cases.mjs';

if (!process.argv.includes('--live')) {
  console.log(`${RECEIPT_CASES.length} cases. Pass --live to call the configured router model.`);
  process.exit(0);
}
if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY is required');
const config = {
  apiKey: process.env.OPENAI_API_KEY,
  degradedModel: process.env.OPENAI_MODEL_DEGRADED ?? 'gpt-4o-mini',
  routerModel: process.env.OPENAI_MODEL_ROUTER ?? 'gpt-4o-mini',
  routerTimeoutMs: Number(process.env.AGENT_ROUTER_TIMEOUT_MS ?? 8000),
};
const client = new OpenAiResponsesClient({ getOrThrow: () => config });
const failures = [];
for (const fixture of RECEIPT_CASES) {
  const result = await classifyReceipt(client, config, {
    ...fixture, now: new Date(RECEIPT_NOW), timezone: 'Asia/Jakarta',
  });
  const mismatches = receiptMismatches(fixture, result);
  if (mismatches.length) failures.push({ id: fixture.id, mismatches });
}
console.log(JSON.stringify({ model: config.routerModel, cases: RECEIPT_CASES.length, failures }, null, 2));
process.exitCode = failures.length ? 1 : 0;
