# CLAUDE.md

NestJS + TypeORM backend service. This file defines the **folder structure** to follow.
When adding code, put it in the location described here. Do not invent new top-level folders.

## Path aliases

- `@/*` → `src/*`
- `@mod/*` → `src/modules/*`

Always import using aliases instead of long relative paths (`../../../`).

## Top-level layout

```
.
├── src/                  # application source (see below)
├── test/                 # e2e tests (app.e2e-spec.ts, jest.config.ts)
├── scripts/              # standalone ops scripts, NOT part of the app build
│   ├── js/               # node scripts (seeds, syncs, tools, one-off jobs)
│   ├── sh/               # shell scripts (e.g. __setup-dev__.sh)
│   └── sql/              # raw SQL helpers
├── docs/                 # documentation
│   └── plans/            # design / implementation plans
├── patches/              # patch-package patches
├── lambdas/              # serverless functions deployed separately
├── samples/              # sample payloads / files (json, xlsx)
├── bin/
├── Dockerfile.<env>      # one per environment (dev, staging, prod, ...)
├── docker-compose.dev.yml
├── jest.config.ts
├── nest-cli.json
├── tsconfig.json / tsconfig.build.json
└── .eslintrc.js / .prettierrc
```

## `src/` layout

```
src/
├── main.ts               # bootstrap
├── app.module.ts         # root module, wires every feature module
├── app.service.ts
│
├── modules/              # feature modules (business domains) — most code lives here
├── libs/                 # clients/wrappers for external 3rd-party APIs
├── services/             # shared infrastructure services (cache, pubsub, microservice clients)
├── providers/            # global providers (global.provider.module.ts)
├── queue/                # BullMQ queue modules & processors
├── jobs/                 # scheduled / cron / background jobs
│
├── config/               # config namespaces (<name>.config.ts) + config.type.ts
├── database/             # TypeORM data source, migrations, seeds
├── entities/             # base/shared entities only (e.g. timestamp.entity.ts)
│
├── base/                 # base classes (e.g. logging.base.ts, queue.base.ts)
├── decorators/           # global decorators (public, roles, internal-api, ...)
├── guards/               # global guards (roles, permissions, internal key)
├── interceptors/         # global interceptors (response, exception, timing)
├── pipes/                # global pipes (validation.pipe.ts)
├── types/                # global .d.ts / type augmentation
├── utils/                # pure, framework-agnostic helpers
├── scripts/              # TS scripts compiled with the app (e.g. pending-migrations.ts)
└── __test__/             # shared test infra
    ├── setup/            # jest setup (env defaults, console mocks)
    └── infra/            # reference/example spec
```

## `src/modules/<feature>/` — feature module

Folder name is **kebab-case, plural** where it makes sense (`projects`, `customers`, `item-categories`).

### Small module (flat)

Use when the module has 1–2 controllers/services:

```
modules/<feature>/
├── <feature>.module.ts
├── <feature>.controller.ts
├── <feature>.service.ts
├── <feature>.constant.ts      # optional
├── dto/
├── entities/
└── __tests__/
```

### Large module (grouped)

Use once there are multiple controllers/services. Only create the sub-folders you actually need:

```
modules/<feature>/
├── <feature>.module.ts
├── controllers/          # <feature>.controller.ts, <feature>-<sub>.controller.ts
├── services/             # <feature>.service.ts, <feature>-<sub>.service.ts
├── dto/                  # create-<x>.dto.ts, update-<x>.dto.ts, filter-<x>.dto.ts
├── entities/             # <x>.entity.ts
├── types/                # <x>.type.ts
├── enums/                # <x>.enum.ts
├── constants/            # <x>.constant.ts
├── interfaces/
├── mappers/              # entity → response mapping
├── events/               # <x>-created.event.ts (event emitter payloads)
├── guards/               # module-scoped guards
├── decorators/           # module-scoped decorators
├── interceptors/         # module-scoped interceptors
├── strategies/           # passport strategies (auth-like modules)
├── utils/                # module-only helpers (query builders, filters)
└── __tests__/            # unit specs for this module
```

Rules:

- Entities belong to the module that owns them (`modules/<feature>/entities`). `src/entities/` is only for shared base entities.
- A sub-domain with its own lifecycle becomes its own module (`projects`, `project-tasks`, `project-stage`), not a sub-folder.
- Something used by only one module stays inside that module; move it to `src/utils`, `src/guards`, etc. only when it's shared.

## `src/libs/<provider>/` — external API client

One folder per 3rd-party integration:

```
libs/<provider>/
├── base.ts               # Base<Provider>Lib: axios instance, auth headers, error handling
├── <provider>.lib.ts     # public methods consumed by modules (or <domain>.lib.ts)
├── interfaces/           # request/response types (index.ts)
└── __tests__/
```

Errors thrown by libs go in `src/utils/errors/<provider>-exception.ts`.

## `src/services/` — shared infrastructure

```
services/
├── cache/                # cache.module.ts, cache.service.ts
├── pubsub/               # pubsub.service.ts
└── mod/                  # clients to other internal microservices
    ├── base/             # base-microservice.module.ts
    └── <service>/        # micro-<service>.module.ts, micro-<service>.service.ts, interface.ts
```

## `src/queue/` — BullMQ

```
queue/
├── interfaces/           # <feature>.interface.ts — job payload types
└── <feature>/
    ├── <feature>.module.queue.ts
    ├── <feature>.processor.ts
    ├── <feature>-<sub>.processor.ts
    └── __tests__/
```

Queue names are declared centrally in `src/utils/constants/queue-names.ts`.

## `src/jobs/` — scheduled / background jobs

```
jobs/<job-name>/
├── <job-name>.module.ts
├── <job-name>.job.ts
├── <job-name>.controller.ts   # optional manual trigger
├── interfaces/ | resolvers/ | utils/   # optional
└── __tests__/
```

Group related jobs under a parent folder when needed (e.g. `jobs/externals/<job>/`).

## `src/config/`

- One file per namespace: `<name>.config.ts` (app, auth, database, mail, file, ...).
- All config types aggregated in `config.type.ts` (`AllConfigType`), used as `ConfigService<AllConfigType>`.

## `src/database/`

```
database/
├── data-source.ts             # TypeORM CLI data source
├── typeorm-config.service.ts
├── migrations/                # <timestamp>-<PascalCaseName>.ts (generated via npm scripts)
├── seeds/
│   ├── run-seed.ts
│   ├── seed.module.ts
│   └── <seed-name>/           # <name>.module.ts, <name>.factory.ts, <name>.data.ts
└── sql/                       # raw SQL used by the app
```

Never hand-edit timestamps of existing migrations; create new ones with `npm run migration:generate` / `migration:create`.

## `src/utils/`

```
utils/
├── core/          # generic helpers (strings, performance, transactions, alert, ...) + index.ts
├── auth/          # auth/scope helpers
├── constants/     # global constants (queue-names.ts, caches.ts, index.ts)
├── crypto/
├── errors/        # custom exceptions (base-exception.ts, <x>-exception.ts)
├── filters/
├── formatters/    # <x>.formatter.ts
├── transformers/
├── types/         # shared TS types (index.ts)
└── validators/    # class-validator custom validators (is-exists.validator.ts, phone.validator.ts)
```

## Naming conventions

| Kind         | Pattern                     |
| ------------ | --------------------------- |
| Module       | `<name>.module.ts`          |
| Controller   | `<name>.controller.ts`      |
| Service      | `<name>.service.ts`         |
| Entity       | `<name>.entity.ts`          |
| DTO          | `<verb>-<name>.dto.ts`      |
| Type         | `<name>.type.ts`            |
| Enum         | `<name>.enum.ts`            |
| Constant     | `<name>.constant.ts`        |
| Guard        | `<name>.guard.ts`           |
| Decorator    | `<name>.decorator.ts`       |
| Interceptor  | `<name>.interceptor.ts`     |
| Event        | `<name>.event.ts`           |
| Queue module | `<name>.module.queue.ts`    |
| Processor    | `<name>.processor.ts`       |
| Job          | `<name>.job.ts`             |
| External lib | `<name>.lib.ts` + `base.ts` |
| Validator    | `<name>.validator.ts`       |
| Unit test    | `__tests__/<name>.spec.ts`  |
| E2E test     | `test/<name>.e2e-spec.ts`   |

All file and folder names are **kebab-case**.

## Tests

- Unit specs live in a `__tests__/` folder next to the code they test (module, lib, queue, job, or shared folder).
- Jest matches `**/*.spec.ts`; `@/` and `@mod/` aliases are mapped in `jest.config.ts`.
- E2E tests live in the root `test/` folder with their own jest config.
