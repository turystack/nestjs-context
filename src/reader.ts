import { z } from 'zod'

import type { RequestContext } from '@/context.types.js'

/**
 * Every kind of reader, in one place so a check can be exhaustive.
 *
 * `operator` and `system` are the words `@turystack/nestjs-events` uses for
 * its `ACTOR_KINDS`: the platform's own person, and no person at all (a
 * consumer, a scheduler, a job). The other three name whose rows a person
 * reads — an organization's (`team`), their own (`person`), or what anyone
 * may see (`public`). An event's `user` actor is split here into `team` and
 * `person`, because what a person may read depends on the audience they read
 * through, not on who they are; `provider` has no reader, a webhook reads as
 * `system`.
 */
export const READER_KINDS = [
	'operator',
	'system',
	'team',
	'person',
	'public',
] as const

/** One of {@link READER_KINDS}. */
export type ReaderKind = (typeof READER_KINDS)[number]

/**
 * Who reads, as the repository filters for it: the rows a reader cannot see
 * never come back.
 *
 * - `operator` — the platform's operator; typically every row.
 * - `system` — no person: a consumer, a scheduler, a CLI.
 * - `team` — a member acting for an organization; its rows.
 * - `person` — someone acting for themselves; their own rows.
 * - `public` — anyone, signed in or not; what is published.
 *
 * Built by the entrypoint (`readerFromContext`, or `{ kind: 'system' }` in a
 * job) and passed to a use-case in its options, never in its input.
 */
export type Reader =
	| {
			kind: 'operator'
	  }
	| {
			kind: 'system'
	  }
	| {
			kind: 'team'
			organization_id: string
			/**
			 * The workspace the session acts in. A table with a `workspace_id`
			 * column then shows that workspace's rows and the rows of no
			 * workspace; another workspace's rows never come back.
			 */
			workspace_id?: string
			/**
			 * For a session of the whole organization: the workspaces where the
			 * person holds a live link. A table with a `workspace_id` column then
			 * shows the rows of these workspaces and the rows of no workspace.
			 * Absent (with no `workspace_id`), no workspace bounds the reader.
			 */
			workspace_ids?: readonly string[]
	  }
	| {
			kind: 'person'
			user_id: string
	  }
	| {
			kind: 'public'
	  }

/** The reader of one kind: `ReaderOf<'team'>` carries `organization_id`. */
export type ReaderOf<TKind extends ReaderKind> = Extract<
	Reader,
	{
		kind: TKind
	}
>

const teamReaderSchema = z.strictObject({
	kind: z.literal('team'),
	organization_id: z.string().min(1),
	workspace_id: z.string().min(1).optional(),
	workspace_ids: z.array(z.string().min(1)).readonly().optional(),
})
const personReaderSchema = z.strictObject({
	kind: z.literal('person'),
	user_id: z.string().min(1),
})
const publicReaderSchema = z.strictObject({
	kind: z.literal('public'),
})

/**
 * {@link Reader} as a schema, every kind — for a boundary the platform alone
 * writes: a message one of its own services published, an operator's CLI
 * argument. `system` and `operator` read everything, so a value anyone else
 * can shape goes through {@link externalReaderSchema} instead. Strict: a key
 * a kind does not carry is refused, so an `organization_id` on a `system`
 * reader is an error, not a silent drop.
 */
export const readerSchema = z.discriminatedUnion('kind', [
	z.strictObject({
		kind: z.literal('operator'),
	}),
	z.strictObject({
		kind: z.literal('system'),
	}),
	teamReaderSchema,
	personReaderSchema,
	publicReaderSchema,
])

/**
 * The readers a value from outside may name: `team`, `person` and
 * `public`. Nothing that crossed an external boundary becomes `system` or
 * `operator` — those are built by the code that is one (`systemReader()`,
 * an operator's session), never parsed.
 */
export const externalReaderSchema = z.discriminatedUnion('kind', [
	teamReaderSchema,
	personReaderSchema,
	publicReaderSchema,
])

/** A reader from outside: `team`, `person` or `public`. */
export type ExternalReader = ReaderOf<'team' | 'person' | 'public'>

/**
 * The system's reader, for code that runs as no person — a consumer, a
 * scheduler, a CLI. Written out by that code, never inferred: no
 * `readerFromContext` call turns a missing session into this one.
 *
 * @example
 * ```ts
 * await this.markOverdue.execute(input, { reader: systemReader() })
 * ```
 */
export function systemReader(): ReaderOf<'system'> {
	return {
		kind: 'system',
	}
}

/**
 * The audiences a request reads through. `system` is not one: no request
 * reads as the system — an operation outside a request does.
 */
export type ReaderAudience = Exclude<ReaderKind, 'system'>

/**
 * The reader of the operation in flight, for the audience its entrypoint
 * serves.
 *
 * - `public` is always `{ kind: 'public' }` — signed in or not, a public
 *   surface reads what anyone may.
 * - With an actor, the audience decides: `team` reads the organization the
 *   session acts under — confined to the workspace the session acts in, or,
 *   for a session of the whole organization, bounded by the workspaces the
 *   person holds a link in (`workspaceIds`) — `person` the session's own id,
 *   `operator` nothing more.
 *
 * It never degrades and never makes up the system: no actor on a non-public
 * audience — no context, a job, or a request whose authentication did not
 * run — throws, as does a `team` session without an organization or
 * `operator` asked for a session that is not one. A job reads as the system
 * by saying so, with {@link systemReader}.
 *
 * The type follows the audience — `'team'` gives `ReaderOf<'team'>` — so the
 * reader passes to a repository whose table declares that kind, and only
 * those: a table never declares a kind it has no use for.
 *
 * @example
 * ```ts
 * const reader = readerFromContext(this.context.get(), 'team')
 *
 * return this.listInvoices.execute(query, { reader })
 * ```
 */
export function readerFromContext<TAudience extends ReaderAudience>(
	context: RequestContext | undefined,
	audience: TAudience,
): ReaderOf<TAudience>
export function readerFromContext(
	context: RequestContext | undefined,
	audience: ReaderAudience,
): Reader {
	if (audience === 'public') {
		return {
			kind: 'public',
		}
	}

	const actor = context?.actor

	if (!actor) {
		throw new Error(
			`[readerFromContext] the "${audience}" audience has no actor — authentication did not run or did not set one; a job passes systemReader() itself`,
		)
	}

	if (audience === 'operator') {
		if (actor.kind !== 'operator') {
			throw new Error(
				`[readerFromContext] the "operator" audience was asked for a session that is not an operator's (actor ${actor.id})`,
			)
		}

		return {
			kind: 'operator',
		}
	}

	if (audience === 'team') {
		if (!actor.organizationId) {
			throw new Error(
				`[readerFromContext] the "team" audience needs the organization the session acts under, and actor ${actor.id} has none`,
			)
		}

		// The session's workspace confines the reader; without one, the
		// workspaces the person holds a link in bound it.
		const inWorkspace = !!actor.workspaceId

		return {
			kind: 'team',
			organization_id: actor.organizationId,
			...(inWorkspace && {
				workspace_id: actor.workspaceId,
			}),
			...(!inWorkspace &&
				actor.workspaceIds !== undefined && {
					workspace_ids: [
						...actor.workspaceIds,
					],
				}),
		}
	}

	if (audience === 'person') {
		return {
			kind: 'person',
			user_id: actor.id,
		}
	}

	// Reached only around the type, from plain JavaScript.
	throw new Error(
		`[readerFromContext] unknown audience ${JSON.stringify(audience)} — one of operator, team, person, public`,
	)
}

/**
 * The reader of a route anyone may open: the person when the authentication
 * left a profile, `public` when it did not.
 *
 * The profile decides, never the missing actor: a request that carries a
 * profile and no actor is one whose authentication went wrong, and it throws,
 * as `readerFromContext(context, 'person')` does, instead of passing for a
 * visit.
 *
 * @example
 * ```ts
 * const reader = openReaderFromContext(this.context.get(), request.profile)
 *
 * return this.getProduct.execute(input, { reader })
 * ```
 */
export function openReaderFromContext(
	context: RequestContext | undefined,
	profile: object | null | undefined,
): ReaderOf<'person' | 'public'> {
	const isVisit = profile === undefined || profile === null

	return isVisit
		? readerFromContext(context, 'public')
		: readerFromContext(context, 'person')
}

/**
 * The reader of an operation on the whole organization that has just opened
 * a workspace and linked the person to it in the same transaction: a `team`
 * reader reads on in the organization's mode — the session's workspace does
 * not confine an act on the organization — with the new workspace among the
 * ones it is bounded by. Any other reader comes back as it is.
 *
 * @example
 * ```ts
 * const workspace = await this.createWorkspace.execute(input, options)
 * const reader = admitWorkspace(options.reader, workspace.workspace_id)
 * ```
 */
export function admitWorkspace<TReader extends Reader>(
	reader: TReader,
	workspaceId: string,
): TReader {
	if (reader.kind !== 'team') {
		return reader
	}

	const bounded = reader.workspace_ids !== undefined || !!reader.workspace_id

	if (!bounded) {
		return {
			kind: 'team',
			organization_id: reader.organization_id,
		} as TReader
	}

	const linked = new Set([
		...(reader.workspace_ids ?? []),
		...(reader.workspace_id
			? [
					reader.workspace_id,
				]
			: []),
		workspaceId,
	])

	return {
		kind: 'team',
		organization_id: reader.organization_id,
		workspace_ids: [
			...linked,
		],
	} as unknown as TReader
}
