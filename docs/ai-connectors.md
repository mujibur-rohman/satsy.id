# AI connectors

The agent supports official OpenAI (default) and Kie.ai. Configure the API and
agent-worker environments with both keys, then restart the running services.
Keys remain server-side; no database migration is needed.

For GPT 5.6 Luna through Kie:

```dotenv
OPENAI_API_KEY=<your OpenAI key>
KIE_API_KEY=<your Kie key>
AGENT_AI_PROVIDER=kie
OPENAI_MODEL_COMPLEX=gpt-5.6-luna
OPENAI_EFFORT_SIMPLE=low
OPENAI_EFFORT_COMPLEX=low
```

To use the same Luna model through official OpenAI, change only
`AGENT_AI_PROVIDER=openai`. Existing installations keep their current model and
OpenAI provider until explicitly changed. The connector also supports the
existing `gpt-5.6-sol` model; switching providers never substitutes Luna for Sol.
Kie model IDs are translated to `gpt-5-6-luna` / `gpt-5-6-sol` at the API boundary.

Kie requests use `https://api.kie.ai/codex/v1/responses`, Bearer authentication,
and `stream: false`. Supported reasoning efforts are `low`, `medium`, `high`,
and `xhigh`; invalid configuration fails at startup.

Models outside that mapping (including the default semantic router and fair-use
model) use official OpenAI. Embeddings, transcription, and file reading also
continue using the OpenAI key. Production still requires it. There is no automatic
provider failover after a Kie error.

Kie's documented request schema only exposes automatic tool selection, but a live
request (2026-09-15, `gpt-5-6-luna`) honours `tool_choice: "required"`: a greeting
with one tool came back as prose 2/2 times with `auto` and as a function call 3/3
times with `required`. The connector therefore forwards `required` when the agent
asks for it. As a guard, a response without a tool call is still rejected before
any success text is returned. Multiple calls are also rejected when the caller permits only one.
Tool arguments still go through the existing application validation.

Kie's documentation does not expose `max_output_tokens`, `prompt_cache_key`,
`parallel_tool_calls`, `temperature`, or strict function schemas. These are omitted
for Kie, so `OPENAI_MAX_OUTPUT_TOKENS` is not enforced by that provider and explicit
cache routing is unavailable. Timeouts and cancellation signals are preserved.
Usage metrics are read when returned; missing metrics default to zero.

Validation: mocked connector and agent tests plus the API build. A live Kie
request still needs to be verified with an account key before production use.

Sources:
- https://docs.kie.ai/market/chat/gpt-5-6-luna.md
- https://docs.kie.ai/market/chat/gpt-5-6-sol.md
- https://developers.openai.com/api/docs/models/gpt-5.6-luna
