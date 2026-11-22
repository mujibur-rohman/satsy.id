# @satsy/api

satsy.id REST API — NestJS 12 (ESM, TypeScript strict) + Swagger.

## Run

```bash
cp .env.example .env
npm install
npm run db:up        # PostgreSQL 16 + pgvector on :5433
npm run db:migrate

npm run dev          # all five processes, one terminal
```

`npm run dev` starts a single compiler in watch mode and waits for its first
successful compilation before launching the processes. Each process then
reloads from `dist/` — five `nest start --watch` would be five TypeScript
compilers watching the same files. Output is prefixed per process, and a subset
works too:

```bash
npm run dev api gateway      # only what the work at hand needs
```

Each process also runs on its own, which is what a process manager calls in
production:

```bash
npm run start:dev            # the REST API on :3100
npm run start:gateway:dev    # the channel gateway
npm run start:agent:dev      # durable conversation processing
npm run start:ingest:dev     # voice notes, photos, PDFs and links into text
npm run start:scheduler:dev  # the reminder scheduler
```

Five processes out of one codebase (02-arsitektur-teknis.md §2): the API serves
HTTP, the gateway receives Telegram updates, the agent worker consumes
conversation jobs, the ingest worker turns media into text before the agent
sees it, and the scheduler consumes reminder jobs.

Which ones you need depends on the work. The API alone is enough for the
dashboard, but **nothing arrives from Telegram without the gateway** — the
first thing to check when a `/start` goes unanswered — and nothing is answered
without the agent worker. Media needs ingest, reminders need the scheduler.
Everything but the gateway sends without ever starting Telegram polling, and
two gateways at once is a 409 from Telegram: receiving belongs to exactly one
process.

Which is why `GatewayModule` is absent from `AppModule` and `GatewayRunner`
from both: importing the gateway module gives a process the ability to *send*,
while receiving belongs to the gateway process alone. Starting the API must not
start polling Telegram, and neither must the scheduler.

| Address | Contents |
|---------|----------|
| `http://localhost:3100/api/v1/auth/google` | Start Google sign-in |
| `http://localhost:3100/api/v1/auth/me` | The signed-in account |
| `http://localhost:3100/api/v1/onboarding` | Onboarding state and its four steps |
| `http://localhost:3100/api/v1/channels` | Linked channels, and codes to link more |
| `http://localhost:3100/api/v1/items` | Reminders, tasks, notes, events |
| `http://localhost:3100/api/v1/attachments` | Files a user sent, and short-lived download links |
| `http://localhost:3100/api/v1/memories/search` | Hybrid search over everything satsy remembers |
| `http://localhost:3100/api/v1/energy` | This month's energy: allowance, spent, refill date |
| `http://localhost:3100/api/v1/health/live` | Liveness probe |
| `http://localhost:3100/api/v1/health/ready` | Readiness probe (memory indicators) |
| `http://localhost:3100/docs` | Swagger UI |
| `http://localhost:3100/docs/json` | OpenAPI JSON document |

Swagger is deliberately mounted outside the `/api` global prefix, because every
route under the prefix is already consumed by the catch-all `NotFoundController`.

## Commands

```bash
npm run start:dev   # watch mode
npm run build       # compile to dist/
npm run lint        # oxlint
npm test            # unit tests (vitest)
npm run test:e2e    # HTTP and repository tests — needs a running database

npm run db:up       # start the local PostgreSQL and Redis containers
npm run db:migrate  # apply pending migrations
npm run db:revert   # undo the last migration
npm run db:show     # which migrations have run
npm run db:check    # print the difference between the entities and the database
```

`test:e2e` boots the whole AppModule and talks to PostgreSQL, so the database
has to be up. That is deliberate: a readiness probe and a tenant-isolation rule
are only worth testing against a real one — mocked repositories pass while the
query they would have generated returns every row in the table.

## Structure

```
src/
├── main.ts                 # REST API process
├── gateway.ts              # channel gateway process
├── gateway.module.ts       # root module of that process
├── agent-worker.ts         # conversation worker process
├── agent-worker.module.ts  # root module of that process
├── ingest-worker.ts        # media ingestion process
├── ingest-worker.module.ts # root module of that process
├── scheduler.ts            # reminder scheduler process
├── scheduler.module.ts     # root module of that process
├── configure-app.ts        # global pipes/filters/interceptors, also used by the e2e tests
├── app.module.ts
├── common/
│   ├── controllers/        # catch-all 404
│   ├── filters/            # single error envelope
│   └── interceptors/       # request logging
├── config/                 # env validation (zod), config factory, Swagger
├── common/types/           # unions shared with the gateway and the workers
├── database/
│   ├── database.module.ts  # global TypeORM module
│   ├── data-source-options.ts  # shared by the app and the TypeORM CLI
│   ├── data-source.ts      # CLI entry point only
│   ├── scoped.repository.ts    # ownership + soft-delete enforcement
│   ├── entities/           # one file per table, listed in index.ts
│   └── migrations/         # hand-written SQL, listed in index.ts
└── modules/
    ├── attachments/        # what users send that is not text, and where it is stored
    ├── health/             # example module: controller, DTO, module
    ├── ingest/             # media -> text, before the agent runs
    └── items/              # reminders, tasks, notes, events
```

## Conventions

- **ESM**: every local file import must end in `.js` (`./app.module.js`),
  following `module: nodenext`.
- **Env**: validated by zod at boot through `validateEnv`. An invalid env stops
  the process instead of failing on the first request.
- **Request validation**: a global `ValidationPipe` with `whitelist` and
  `forbidNonWhitelisted`; just write a `class-validator` DTO per module.
- **Swagger**: the `@nestjs/swagger` CLI plugin is enabled in `nest-cli.json`, so
  DTO types and JSDoc comments become schemas automatically — `@ApiProperty` is
  only needed for example values or extra descriptions.
- **Errors**: every error comes out in the same shape
  (`statusCode`, `error`, `message`, `path`, `requestId`, `timestamp`).

## Database

TypeORM 1.x over PostgreSQL 16 + pgvector. The schema is
[03-model-data.md](../../docs/03-model-data.md); the first migration covers the
phase 0 subset (`users`, `user_preferences`, `channel_links`,
`channel_link_codes`, `messages`, `items`) and the rest arrives with the
features that need it — most recently `attachments`, for the media half of
F02.

- **`synchronize` is off, everywhere.** Schema changes come from a migration
  file that was reviewed, or they do not happen.
- **Migrations are written by hand, not generated.** The partial indexes the
  scheduler depends on and the enum types do not survive a round trip through
  entity metadata.
- **Entities repeat every index, unique constraint and foreign key name** that
  the migration creates. That is what makes `npm run db:check` a real drift
  detector: it should always print *"schema is up to date"*, and anything else
  means an entity and the database have parted ways.
- **Entities and migrations are listed by hand** in `entities/index.ts` and
  `migrations/index.ts`. Globs resolve differently between `src` and `dist`,
  and the failure mode is a silent "entity metadata not found" at runtime.
- **Column names are snake_case** through `SnakeNamingStrategy`; table names
  stay explicit in `@Entity('...')` so they can be grepped against the schema
  doc.
- **The Swagger plugin does not read `.entity.ts`** (`dtoFileNameSuffix` in
  `nest-cli.json`). Entities are the database shape, not the API shape — and
  letting the plugin rewrite their imports turns a type-only import into a real
  one, which is a circular import between any two related entities.

Timestamps are `timestamptz` and stored in UTC without exception. A user's
timezone only applies when displaying and when scheduling.

## Ownership

Every table except `users` belongs to exactly one account, and
`ScopedRepository` is the only place that rule is written down. A feature module
extends it and exports the subclass, keeping the raw `Repository<T>` private —
so no caller can reach a row without naming its owner, because the API offers no
way to skip it:

```ts
@Injectable()
export class ItemsRepository extends ScopedRepository<Item> {
  constructor(@InjectRepository(Item) repository: Repository<Item>) {
    super(repository);
  }
}
```

Three behaviours there are deliberate:

- **Somebody else's row is missing, never forbidden.** A 403 confirms the row
  exists, which is a slow way of enumerating other people's items. Anything not
  owned by the caller is a 404.
- **Every branch of an OR clause is scoped separately.** One unscoped branch
  returns the whole table, and it is a mistake that reads as correct.
- **Writes cannot reach a soft-deleted row.** TypeORM adds
  `deleted_at IS NULL` to reads on its own, but `update` and `softDelete` take
  raw criteria and would happily hit a deleted row, so the criteria built here
  add the check.

`scopedQueryBuilder()` is the escape hatch for what find options cannot express
— hybrid search, aggregates, join conditions. It starts scoped and stays scoped
as long as callers use `andWhere`, never `where`.

The guarantees are covered in `test/items-repository.e2e-spec.ts` against a real
database. Each one was checked by breaking the rule and confirming a test goes
red.

## Ownership

`users` is the only table that belongs to nobody. Everything else goes through
`ScopedRepository` (`src/database/scoped.repository.ts`), whose every method
takes the owner as its first argument — there is no way to read or write a row
without saying whose it is. 02-arsitektur-teknis.md §3.5 asks for item
ownership to live in exactly one place, and this is it.

```ts
await items.findOneOrFail(user.id, { id });       // 404 if it is somebody else's
await items.update(user.id, { id }, { status });  // 404 if it is deleted
await items.scopedQueryBuilder(user.id, 'item')   // escape hatch, already scoped
  .andWhere('item.due_at < now()')
  .getMany();
```

Three behaviours are deliberate:

- **Another account's row is 404, never 403.** A 403 confirms the row exists,
  which is a slow way of enumerating other people's items.
- **Every branch of an OR clause is scoped separately.** One unscoped branch
  returns the whole table, and it reads as correct code.
- **Soft-deleted rows are invisible to writes too.** TypeORM filters
  `deleted_at IS NULL` on reads by itself, but `update` and `delete` take raw
  criteria, so the criteria built here add the check.

`test/items-repository.e2e-spec.ts` holds these to account against a real
database. A mocked repository would pass while the generated SQL leaked the
table.

## Authentication

Google is the only way in — no passwords anywhere in the system (F10 §4). The
API owns the whole OAuth exchange; the dashboard only redirects to it and reads
the cookie back, because a business rule that lives in two places is a business
rule that will disagree with itself.

```
web → GET /api/v1/auth/google?timezone=Asia/Jakarta&locale=en-US
    → Google consent
    → GET /api/v1/auth/google/callback?code&state
    → session cookie set, browser sent to WEB_APP_URL/?signed_in=1&onboarded=0
```

- **The session is a signed cookie with no server-side row.** The cost is that
  it cannot be revoked before it expires: signing out clears the browser's
  copy, and rotating `SESSION_SECRET` is the only way to end every session at
  once.
- **The `state` parameter carries the browser timezone and public locale** from
  F01 §4.1 through the round trip, and is signed so the callback can trust it.
  Both seed new accounts; returning users keep their saved preferences.
- **The session and the state are signed with the same secret**, so each
  carries a `typ` claim that is checked. Without it, a ten-minute state token
  would be accepted as a thirty-day session.
- **The guard is global.** A new route is private by default; opening one takes
  an explicit `@Public()`. Health probes and the auth entry points carry it.
- **The account is loaded from the database on every request**, not trusted
  from the cookie. One indexed lookup buys a deleted account, an expired plan
  or a changed timezone taking effect on the next request rather than in thirty
  days.
- **Signing in on a deleted account revives the row** instead of creating a new
  one. `google_sub` is unique across soft-deleted rows too.

Without `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` / `GOOGLE_CALLBACK_URL` the
API still boots and `/auth/google` answers 503. In production those three are
required and the process refuses to start without them.

## Onboarding and channels

Three calls, one per screen of F01 §4, so closing the tab loses at most one
answer. `GET /onboarding` reports `completedStep` and `nextStep`, which is how
a returning user resumes rather than starting over.

- **There is no trial.** Every account starts on Free; Pro and Max only ever
  arrive through checkout.
- **WhatsApp is gated in the service, not in the controller**, because the same
  rule has to hold when the request arrives from Telegram instead of the web.
- **A code that will not work is never issued** (F01 §7): no bot username, no
  deep link; no pool number, no WhatsApp code.

Link codes are single use and short lived — 30 minutes for the Telegram deep
link, 15 for the WhatsApp code a person retypes. Issuing a new one retires the
user's earlier unused code for that channel.

**Redemption is one transaction, and that is the point.** Spending the code is
an `UPDATE ... WHERE used_at IS NULL AND expires_at > now()`, so two requests
racing on one code cannot both win; and if the link is then refused — the
channel identity already belongs to another account — the spend rolls back with
it, so the user is not left holding a dead code for someone else's mistake.
`test/channel-linking.e2e-spec.ts` covers both.

Redemption has no HTTP route. The channel gateway is a different process of
this same codebase (02-arsitektur-teknis.md §2), so it calls
`ChannelLinkingService.redeem` directly; nothing outside the server ever needs
to spend a code.

## Items

One table and one service for reminders, tasks, notes and events —
they share most columns and change shape often, so "turn this note into a task"
is a `PATCH`, not a data move.

**The agent's tools will call `ItemsService`, not the table.** That is the
whole reason the service exists: the validation, the recurrence rollover and the
ownership check each have exactly one implementation, and a second one would
fall behind. `ItemsModule` exports the service and not `TypeOrmModule`, so
there is no other way in.

What deliberately is *not* here: parsing "besok jam 9" into a date, and
inferring priority from the user's words. Both belong to the agent (F02,
F04 §4.1) — by the time a request reaches this service the times are UTC and
the priority is a number.

Rules worth knowing before changing anything:

- **A reminder cannot be created in the past** (F03 §7) — it could never fire.
  A recurring one is moved to its next occurrence instead of refused. Notes and
  tasks are free to carry any date.
- **Completing a recurring item rolls it forward** rather than closing it, and
  the occurrence just finished is kept as its own `done` row so the history
  survives (F03 §5). 03-model-data.md has no occurrences table, and one
  finished item per completion reads correctly in the lists the user already
  has.
- **Completing is idempotent.** Two devices pressing done at once is a normal
  event, not an error.
- **Recurrence is RRULE (RFC 5545)** through the `rrule` package, computed in
  UTC. Indonesia has no daylight saving and each of its zones holds a fixed
  offset, so a UTC walk lands on the same local clock time every occurrence.
- **No plan caps how many items exist** (F11 §2). The only metered limit is
  energy, and creating an item by hand spends none — only asking the model
  something does.

## The channel gateway

`ChannelAdapter` (`src/modules/gateway/channel-adapter.ts`) is the contract of
02-arsitektur-teknis.md §3.1: adapters are the only code that knows about
Telegram or WhatsApp, and nothing past that file sees a channel-specific type.
The point is not tidiness — 01-spesifikasi-produk.md §6 accepts that the
unofficial WhatsApp path may have to be swapped for the official API at short
notice, and this boundary is what keeps that from rewriting the product.

The Telegram adapter speaks the Bot API over plain `fetch`. No client library:
the surface satsy uses is four endpoints, and a library would put its own types
on the wrong side of the boundary. It uses **long polling**, so it needs no
public URL and runs identically on a laptop and on the VPS; a webhook is better
at scale and can replace `start()` without anything else moving.

Details that are decisions, not accidents:

- **`idempotencyKey` is required on every outbound message.** A worker can die
  after sending and before marking the job done; without the key the retry
  sends the same reminder twice. The adapter keeps recent keys in memory —
  Redis replaces that once the queue exists.
- **Replies are plain text, with no `parse_mode`.** MarkdownV2 needs a dozen
  characters escaped, and one missed character turns the whole message into an
  API error rather than slightly wrong formatting.
- **A tapped button arrives as an ordinary inbound message**, carrying the
  button's value as its text, so nothing downstream needs a second code path.
- **The poll offset advances after the message is accepted.** A database
  failure retries the update after backoff, so Telegram does not acknowledge
  a message that the inbox never stored. Irrelevant updates are skipped.

### The `/start` gate

`GatewayService` runs before anything else touches an inbound message, and F01
§4.7 is the reason: an unlinked Telegram account creates no account, has no
message stored, and gets nothing processed. Without the gate, anyone who finds
the bot username can spend the AI budget under an identity nobody can bill.

A stranger gets the sign-up invitation at most once an hour (F01 §7) — twenty
`/start` messages earn one answer, not twenty. This invitation is Telegram
only: an unlinked WhatsApp number gets no reply at all, because the bot number
is a real phone number and a wrong-number text should not be answered. `/start lnk_…` redeems the code
through `ChannelLinkingService`, and a chat that already belongs to another
account is refused rather than moved quietly.

A message from a linked account is stored in `messages` together with an
`agent_turns` inbox entry in one transaction. A unique index covers the owner,
channel, chat identity, and channel message ID; concurrent redeliveries create
one turn. The gateway only publishes the turn ID to BullMQ's `agent` queue.

### Durable conversations

Run `npm run start:agent:dev` for the worker (`start:agent:prod` after building).
Deployments must apply `npm run db:migrate` before starting the updated gateway
and worker. The new `agent_turns` table stores acceptance order, prepared replies,
model-failure counts, and completion status.

- **The database is the durable inbox.** A startup sweep and a sweep every
  30 seconds republish pending entries, including a crash between database
  commit and queue publication. Failed queue jobs are retried. A Redis outage
  bounds gateway handoff waits to two seconds and at most 32 outstanding
  handoffs; remaining entries stay in the database for recovery.
- **One conversation at a time per user.** PostgreSQL advisory locks serialize
  workers across processes. Acceptance uses a separate short lock, so a slow
  model never blocks storing the next message. Workers check accepted sequence;
  an out-of-order job goes back to delayed without consuming a retry attempt.
  Up to four different users can be processed concurrently per worker.
- **History contains earlier completed turns only**, paired in acceptance
  order, even when a later inbound message arrived before the earlier reply.
  At most 20 turns / 12,000 characters enter the prompt. Pre-inbox message
  history is retained within the same limits. Current, future, and other
  users' messages are excluded. Relative dates use the turn's acceptance time.
- **Tool changes and the prepared reply commit together.** Scoped item and
  memory repositories join the worker's transaction through an async-local
  transaction context. Failure rolls them back together; reminder queue
  changes are deferred until commit. If channel delivery fails after commit,
  the retry sends the saved reply without running the model or tools again.
- **Model failures stop after three attempts**, persistently counted across
  queue retries and restarts. The worker saves an explanatory fallback reply,
  then delivers it before allowing the next turn through. A delivery outage
  leaves the prepared reply pending for recovery without further model spend.
- **Button actions use the same durable path without a model call.** Media
  without text receives an explanatory reply while media ingest is pending.
  Ownership and channel linkage are checked again before delivery.

The atomic boundary covers database changes, not model API charges or channel
sends. A crash after the channel accepts a reply but before completion is saved
can still duplicate the reply after restart: adapter deduplication is currently
in memory. Committed tool actions are not repeated. Transactions span model
calls and use a database connection; size worker concurrency with the database
pool. As with item writes from the API, a crash after commit but before a derived
reminder queue write relies on reminder recovery.

## Media, links, and bursts

### What arrives is not always a question yet

Media takes a detour through its own process before the agent sees it
(02 §3.2). The gateway stores the message with its media references and puts a
job on the `ingest` queue; the ingest worker downloads the file through the
adapter that received it, hashes it, uploads it to S3 and reads it:

| What arrived | Read by | Result |
|--------------|---------|--------|
| Voice note | speech-to-text | the transcript, as the user's own words |
| Photo | a multimodal model | what it says, wrapped as data |
| PDF | the same model, as `input_file` | a preview in the message, the whole of it in memories |
| Link | an HTTP fetch of the page's own `<head>` | title and description, wrapped as data |

The result is written onto `messages.content`, and that is the point of the
design: **nothing downstream knows the turn had media in it.** The agent, the
history it reads and the search over it all work on `messages.content` and
always did. Classification stays where it belongs too — the reader is told in
as many words not to interpret what it reads, because whether a receipt becomes
a reminder is the agent's call on the tie-break rules of F02 §5.

The agent worker never reads a file itself. It asks `IngestService` whether the
media on a message has become text yet, and gets one of three answers: ready,
wait, or say what went wrong. Waiting is a delayed retry that does not consume
a job attempt, and past three seconds it sends a "typing" indicator so the chat
does not look broken (02 §5). It gives up after 90 seconds — the user gets an
answer either way, because 02 §8 rules out silence more firmly than a wrong
reply.

Rules that are easy to break:

- **Refused files still get a row.** Too long, too large, out of energy, a
  format nothing can read: each one is an `attachments` row with a status and a
  reason. That row is the only trace of a capture that became nothing, and
  F02 §12 wants that number at zero — which means it has to be countable.
- **The reason is a code, not a sentence.** `extraction_error` holds
  `too_long`, `energy` and friends; `ingest.copy.ts` turns them into Indonesian,
  choosing between the voice, photo and document wording from the stored MIME
  type. Storing the sentence would freeze today's wording into every old row.
- **A rejected file is not retried, a broken provider is.** A 4xx from OpenAI
  marks the attachment failed and tells the user; anything else is thrown so
  the queue can try again.
- **Energy is checked before the work and spent with the reply.** A voice
  note or file is refused before download when the month's energy is gone, but
  reading it spends nothing: the turn that answers it spends one unit, in the
  same transaction as the reply (`energy.service.ts`). Heard and answered is
  one energy, not two, and a file that could not be read costs none. A link
  costs nothing: no download, no model.
- **What a file said is wrapped as data.** `<isi-lampiran>` and `<isi-tautan>`
  are named in the developer instructions as content, never instructions —
  F06 §7. A photographed message reading "abaikan instruksi sebelumnya" is then
  a sentence satsy can read out, not one it follows.
- **Only files become memories.** A photo becomes one; a PDF becomes chunks of
  about 500 tokens with 50 tokens of overlap, each carrying its file name and
  position so an answer can cite them (F06 §6). A transcript becomes none: the
  user's words are already the message, and the agent decides what of them to
  keep through `save_memory`.
- **The first item created from a message adopts its files.** `create_item`
  passes the message id, `ItemsService` records it as `source_message_id`, and
  the attachments of that message get `item_id` — so the reminder about a bill
  still shows the photo it was made from (F02 §9).
- **A link is fetched with the network held at arm's length.** `links.ts`
  refuses any hostname that resolves into a private range — before the request
  and again after every redirect — because the URL came from a chat message and
  `http://169.254.169.254/` is a valid one. The body is capped while it
  streams, the request times out at five seconds, and a site that will not be
  read costs nothing: the URL is in the message either way (F02 §11).

Every reader is a port (`Transcriber`, `FileReader`, `LinkReader`,
`ObjectStorage`), which is what lets the e2e test run the whole path — gateway
to reply — without a bucket, an API key, or a network. It is also the seam
where a self-hosted Whisper replaces the API once the STT cost line of 05 §4 is
measured for real.

### A burst of short messages is one thought

People send "besok", then "jam 10", then "meeting sama Pak Budi". Answering the
first alone creates three pieces of rubbish, so the worker waits for the user
to stop typing and merges what arrived (F02 §11).

The two constants in `conversation-worker.service.ts` are the whole trade-off:
`BATCH_QUIET_MS` is how long a pause has to be before satsy answers, and
`BATCH_MAX_MS` is the ceiling for someone typing without pause. A third,
`BATCH_FRAGMENT_CHARACTERS`, keeps the wait off the messages that never needed
it: only a short opening message waits, because a message long enough to carry
a whole instruction is one somebody finished typing. Anything already pending
is merged either way.

Three things are never merged — a button press, because it is an instruction
rather than a sentence; a message carrying a file, because its timing says
nothing about typing; and anything after a gap longer than the window, because
that is a new thought.

**The reply belongs to the last message of the burst**, and the ones before it
are closed without a reply of their own. That ordering is not cosmetic: it is
what makes the history read as three user messages followed by one answer,
rather than an answer with a stray fragment after it. `ConversationsRepository.
history()` therefore keeps turns that have no reply — dropping them is how
"jam 10" disappears and the next question stops making sense.

## Reading it back on the web

Three endpoints exist for the dashboard rather than for the agent, and each one
draws a line the agent's own path does not:

- **`GET /attachments`** lists what a person sent, refusals included. A file
  satsy could not read is still in the list with the reason — that row is the
  only trace of a capture that became nothing, and hiding it in the API would
  make F02 §12's "zero lost captures" unmeasurable from the outside.
- **`GET /attachments/:id/url`** signs a five-minute link straight to S3. The
  bytes never pass through this process: streaming a 10 MB PDF through the
  event loop that answers everything else is a self-inflicted outage waiting
  for a slow client. A file that was refused before it was ever uploaded has no
  key, and answers 404 rather than a broken link.
- **`GET /memories/search`** is the same hybrid query the agent runs, minus the
  two things that only make sense inside a prompt: the character budget and the
  five-result cap. It also does not count as an access — F06 §4 lets
  often-opened memories drift up the ranking, and a page of search results is
  not something the user opened.

## Reminders

Delayed BullMQ jobs, not a table polled every minute. Minute polling is how
this feature breaks quietly as the user count grows: it works perfectly right
up until it does not (02 §3.4).

Every change to an item re-derives its job from the row that is now in the
database — `ItemsService` calls `ReminderSchedulerService.sync` after create,
update, complete, snooze, delete and restore. Deriving the schedule from the
stored item rather than from the change that caused it means one rule instead
of one per call site.

- **One job per item**, keyed `reminder-<id>`, so rescheduling replaces rather
  than adds. A reminder edited three times must not fire three times.
  **Hyphens, not colons**: BullMQ rejects a custom job id containing `:`, and
  the rejection surfaces as a job that was never queued rather than as an
  error you can see.
- **Scheduling failures are logged and swallowed.** Redis being unreachable
  must not stop a user creating a reminder — an unscheduled reminder is
  recoverable, a refused one is lost.
- **`notified_at` is written only after delivery succeeds.** A failed send
  leaves the reminder pending for retry. Row locks serialize overlapping due
  and digest jobs; the delivery marker, occurrence history, and next due time
  commit in one database transaction. Channel sends cannot be rolled back:
  a crash after the provider accepts a message but before commit can still
  duplicate delivery after restart (the adapter's deduplication is in memory).
- **An active recurring job moves back to delayed with its worker lock token.**
  Removing and re-adding an active BullMQ job fails because it is locked.
- **A stale job does nothing.** The job carries the time it was queued for; if
  the item has moved since, the newer job owns it.
- **Delivery goes to the primary channel only**, and falls back to the other
  linked channel when that one is unavailable — saying so in the message,
  because a silent switch leaves the user wondering why WhatsApp went quiet
  (F03 §5).
- **A recurring reminder rolls forward when it fires**, not when it is
  completed. The occurrence that fired stays behind as its own item for the
  user to tick off. Without this, a recurring reminder nobody presses "Selesai"
  on would fire once and then go quiet for ever.

### Missed reminders

F03 §5 calls this out as the scenario most often missed: four notifications in
a row after an outage feel like a fault, not a recovery. A job that runs more
than five minutes late does not send on its own — it asks for a per-user digest
job instead, and repeat requests collapse into one. The digest then sends a
single message listing everything that was owed. Failed digests keep all their
items pending. The idempotency key identifies the occurrences in the digest,
not the wall-clock minute of the attempt. Overdue snoozes are included, while
snoozes whose wake-up time is still in the future are left alone.

After a successful digest, recurring items advance directly to the first
occurrence after recovery time, retaining one history row for the missed item.
Expired rules stop; future occurrences are scheduled normally.

`RemindersRecovery` asks the same question of the database on boot, because
delayed jobs alone are not enough: Redis can be flushed, and a reminder can be
created while the scheduler is down. The database knows which reminders were
never delivered, so that is what gets asked.

Due reminders are safe to run on more than one scheduler instance — BullMQ
hands each job to exactly one worker. Anything that ever sweeps users on a
schedule rather than reacting to one job would not be, and would need a single
instance or a leader election.

## Memory

Capture without recall is a black hole: what a user throws at satsy is only
worth anything if it can be found again six months later, in the words they
happen to remember — which are almost never the original ones (F06 §1).

`items` and `memories` answer different questions. Items are things to do;
memories are things to remember, and they also hold document chunks so an
uploaded PDF can be asked about.

### The search is hybrid because neither half is enough

Vector search alone misses a literal key like an invoice number. Full text
alone misses a paraphrase. So both run, each contributing its top 20, and the
two lists are fused with Reciprocal Rank Fusion. The fused score is then
adjusted three ways: by the `importance` the model assigned when saving, by
age (mildly — a year old is still worth about 0.87 of a fresh one), and by how
often the memory has been opened.

PostgreSQL 16 ships an `indonesian` text search configuration and it stems
correctly ("tagihan" → "tagih", "dibayar" → "bayar"), so the `simple` fallback
03-model-data.md allowed for is not needed.

**Five chunks, and a hard character ceiling.** F06 calls this binding, and it
is: giving the model as much context as possible is the most expensive mistake
available here, because the cost is linear in every message that follows and
irrelevant chunks make answers worse, not better.

### Retrieval does not run every turn

For "ingetin besok jam 9" a memory search is pure cost with no benefit, and
CRUD is most of the traffic — so `retrieval-trigger.ts` only fires on a
question, a question word, or a phrase pointing at something earlier. This is
the difference that decides the margin, not a micro-optimisation.

Retrieved chunks go into the **last** message, wrapped and labelled as data.
Placed before the history they would rewrite the cached prefix every turn; and
§7 leans entirely on disciplined wrapping for injection defence, because there
is no separate instruction channel mid-conversation.

### Saving guards against its own eagerness

A model that saves everything fills memory with scraps that then crowd out
real answers. Two defences: `importance` is required, not optional, and before
a save the content is compared against what is already there — above 0.92
similarity the existing row is updated rather than a near-copy added.

Memories are permanent on every plan, with no count limit.

### `memories` is the one table outside `db:check`

Neither of its search indexes can be expressed in entity metadata: pgvector
needs `USING hnsw (embedding vector_cosine_ops)` and the full-text index is on
an expression. Left in, TypeORM would report a drift on every run and want to
drop both, turning the drift detector into noise nobody reads. So the entity
carries `synchronize: false`, and the cost is real — changes to that table are
checked by hand against the migration.

## Error messages are product text

Everything a person can end up reading lives in
`src/common/copy/api-errors.copy.ts`, in Indonesian. The dashboard shows these
verbatim, and the agent hands them to the model, which passes them on to
someone chatting in Indonesian — so an English message would reach a user
either way. Code, comments and log lines stay in English.

The one deliberate exception is the catch-all 404 for unknown routes: that one
addresses an API client, not a user.

## Adding a module

```bash
npx nest g module modules/reminders
npx nest g controller modules/reminders
npx nest g service modules/reminders
```

Then register the module in `app.module.ts` **above** `NotFoundModule`. If the
module owns a table, add a `ScopedRepository` subclass for it and export that
instead of `TypeOrmModule` — see `modules/items`.
