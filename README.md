<div align="center">
  <a href="https://tury.dev"><img src="https://tury.dev/logo.svg" alt="Turystack" width="88" height="88" /></a>
  <h1>@turystack/nestjs-context</h1>
  <p>The context of a request, readable from any layer of a NestJS app without passing it along.</p>
  <p>
    <a href="https://www.npmjs.com/package/@turystack/nestjs-context"><img src="https://img.shields.io/npm/v/@turystack/nestjs-context" alt="npm version" /></a>
    <a href="https://github.com/turystack/nestjs-context/actions/workflows/typecheck.yml"><img src="https://github.com/turystack/nestjs-context/actions/workflows/typecheck.yml/badge.svg?branch=main" alt="Typecheck and Lint" /></a>
    <a href="https://github.com/turystack/nestjs-context/actions/workflows/tests.yml"><img src="https://github.com/turystack/nestjs-context/actions/workflows/tests.yml/badge.svg?branch=main" alt="Tests" /></a>
    <a href="https://github.com/turystack/nestjs-context/actions/workflows/build.yml"><img src="https://github.com/turystack/nestjs-context/actions/workflows/build.yml/badge.svg?branch=main" alt="Build" /></a>
    <a href="https://github.com/turystack/nestjs-context/actions/workflows/tests.yml"><img src="https://img.shields.io/badge/coverage-%E2%89%A585%25%20per%20file-brightgreen" alt="Coverage of at least 85% in every file" /></a>
    <a href="https://www.typescriptlang.org"><img src="https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&amp;logoColor=white" alt="TypeScript" /></a>
    <a href="https://github.com/turystack/nestjs-context/blob/main/LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
  </p>
  <p>
    <a href="https://tury.dev/libs/nestjs-context">Documentation</a> ·
    <a href="https://www.npmjs.com/package/@turystack/nestjs-context">npm</a> ·
    <a href="https://github.com/turystack/nestjs-context/issues">Issues</a>
  </p>
</div>

## What it solves

Request-scoped context (correlation id, actor, tenant) propagated across use-cases, events and handlers via AsyncLocalStorage.

- **One correlation id** for every log, event and outgoing call of an operation.
- **Who is acting:** the person, the organization and the workspace of the session.
- **Who a read is for:** `Reader` keeps the rows a person cannot see from coming back.
- **A clock to inject**, and `fixedClock` to stop it in a test.

## Installation

```bash
pnpm add @turystack/nestjs-context
```

### Peer dependencies

The host application provides these:

```bash
pnpm add @nestjs/common @nestjs/core @turystack/nestjs-config reflect-metadata zod
```

Optional — install only the ones whose feature you use:

```bash
pnpm add @turystack/nestjs-database @turystack/nestjs-logger @turystack/nestjs-observability @turystack/nestjs-audit @turystack/nestjs-cache
```

## Example

```ts
import { Injectable, Module } from '@nestjs/common'
import { ContextModule, ContextService } from '@turystack/nestjs-context'

@Injectable()
export class CancelOrderUseCase {
  constructor(private readonly context: ContextService) {}

  async execute(order_id: string) {
    const { actor, correlationId } = this.context.require()

    return { cancelled_by: actor?.id, correlation_id: correlationId, order_id }
  }
}

@Module({
  imports: [ContextModule.register()],
  providers: [CancelOrderUseCase],
})
export class AppModule {}
```

## Who acts

`RequestActor` carries `id`, `organizationId`, `locale` and — for the audit
trail — `kind` (`operator` on an operator audience, else `user`), `sessionId`
and `client`; `RequestContext` carries the request's `ipAddress` and
`userAgent` (filled by `@turystack/nestjs-server`) and `provider`, which a
webhook sets (`contextService.set({ provider: 'stripe' })`) so what it
publishes is the provider's. `@turystack/nestjs-events` reads them into the
actor block of every event it publishes; `@turystack/nestjs-audit`'s
`auditActor()` reads them through the reader this package registers at boot
(`registerAuditContext`, inverted: the audit lib never imports this one).

## Who reads

`Reader` is who a read is for, as `@turystack/nestjs-database` filters it
(`defineReaders`): the rows a reader cannot see never come back.

| `kind` | Who | Carries |
|---|---|---|
| `operator` | the platform's operator | — |
| `system` | no person: a consumer, a scheduler, a CLI | — |
| `team` | a member acting for an organization | `organization_id` |
| `person` | someone acting for themselves | `user_id` |
| `public` | anyone, signed in or not | — |

`operator` and `system` are the words `@turystack/nestjs-events` uses in its
`ACTOR_KINDS` (`user`, `operator`, `system`, `provider`). An event's `user` is
split here into `team` and `person` — what a person may read depends on the
audience they read through, not on who they are — and a webhook (`provider`)
reads as `system`. `READER_KINDS` lists the five; `ReaderOf<'team'>` is one
kind's shape.

Two Zod schemas (strict) parse a reader at a boundary:

- `externalReaderSchema` — `team`, `person`, `public` only. Use it for any
  value someone outside could shape: nothing parsed from outside becomes
  `system` or `operator`, which read everything.
- `readerSchema` — every kind, for a boundary only the platform writes (a
  message its own service published).

`readerFromContext(context, audience)` builds the reader of the operation in
flight, for the audience its entrypoint serves:

```ts
const reader = readerFromContext(this.context.get(), 'team')

return this.listInvoices.execute(query, { reader })
```

- `public` is always `{ kind: 'public' }`, signed in or not.
- `team` is the session's `organizationId`; `person` its `id`; `operator`
  requires an operator's session (`actor.kind === 'operator'`).
- It never degrades and never makes up the system: no actor on a non-public
  audience — no context, a job, a request whose authentication did not run —
  **throws**, and so do a `team` session without an organization and
  `operator` for a session that is not one.

A route anyone may open, signed in or not, takes
`openReaderFromContext(context, profile)`: the `person` when the authentication
left a profile, `public` when it did not. A profile with no actor in the context
throws instead of passing for a visit.

```ts
const reader = openReaderFromContext(this.context.get(), request.profile)
```

A consumer, a scheduler or a CLI reads as the system by writing it out:

```ts
await this.markOverdue.execute(input, { reader: systemReader() }) // { kind: 'system' }
```

`zod` is a peer for `readerSchema`.

## Tests

`runInTest({ runId }, work)` marks an operation as part of a test. Inside it
`@turystack/nestjs-database` writes test rows; outside, it does not see them.
`@turystack/nestjs-cache` keeps its entries apart, and
`@turystack/nestjs-events` carries the mark to the worker. `isInTest()` and
`currentTest()` read it.

Whoever opens it proves the test first: `@turystack/nestjs-testing` checks the
key and the run of a request.

## Specs

`@turystack/nestjs-context/testing` exports `fixedClock(now)`: a real
`ClockService` stopped at `now`, so `now()`, `timestamp()` and `in()` all agree.
`now()` returns a copy — assert with `toEqual`.

```ts
import { fixedClock } from '@turystack/nestjs-context/testing'

const signIn = new SignIn(userRepository, fixedClock(new Date('2026-09-07T09:41:33Z')))
```

## Documentation

Options, API reference and examples:

**https://tury.dev/libs/nestjs-context**

## Development

```bash
pnpm install
pnpm typecheck
pnpm check
pnpm test
pnpm build
```

## License

[MIT](https://github.com/turystack/nestjs-context/blob/main/LICENSE) © Turystack
