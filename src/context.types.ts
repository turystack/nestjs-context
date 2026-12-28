/** The role a session acts with: its id, its name and the keys it grants. */
export type RequestActorRole = {
	roleId: string
	name: string
	permissionIds: readonly string[]
}

/** Who is performing the operation, when the request is authenticated. */
export type RequestActor = {
	/** Stable identifier of the authenticated principal. */
	id: string
	/**
	 * The person's preferred locale, from their profile — what content reads
	 * in when the request names none with `x-locale`; it wins over the
	 * browser's `Accept-Language`.
	 */
	locale?: string
	/** Organization the principal acted under, when the product is multi-tenant. */
	organizationId?: string
	/**
	 * Workspace the session acts in, inside `organizationId`; absent when it
	 * acts for the whole organization. A `team` reader is then confined to it
	 * (`readerFromContext`): rows of another workspace never come back.
	 */
	workspaceId?: string
	/**
	 * The workspaces of `organizationId` where the person holds a live link,
	 * for a session that acts for the whole organization: a `team` reader then
	 * sees rows of these workspaces alone. Absent, no workspace bounds it.
	 */
	workspaceIds?: readonly string[]
	/**
	 * The role the session acts with — held in `workspaceId` when the session
	 * acts in one, otherwise in the organization as a whole. What the access
	 * check reads its keys from.
	 */
	role?: RequestActorRole
	/**
	 * `operator` when the session acts as the platform's operator (a session
	 * on an audience `@turystack/nestjs-access` marks `operator`); absent, or
	 * `user`, for a person acting for themselves or their organization. What
	 * an audit trail records as `actor_kind`.
	 */
	kind?: 'operator' | 'user'
	/** The sign-in the request rides on, when the token names one. */
	sessionId?: string
	/** The OAuth client that sign-in was made through (`console`, `backoffice`). */
	client?: string
}

/**
 * Context carried across a whole operation — HTTP request, scheduled tick,
 * queue message or CLI invocation — regardless of how many layers it crosses.
 *
 * Read it through {@link ContextService}; never thread it through method
 * signatures.
 */
export type RequestContext = {
	/** Authenticated principal, populated after authentication resolves. */
	actor?: RequestActor
	/** Extra low-cardinality labels propagated with the operation. */
	attributes?: Record<string, string>
	/**
	 * Identifier that ties every log, span, event and downstream call of this
	 * operation together. Generated at the entrypoint when the caller did not
	 * provide one.
	 */
	correlationId: string
	/**
	 * The locale the request named with `x-locale`, normalized (`pt-br`).
	 * Read the operation's locale through {@link currentLocale}.
	 */
	locale?: string
	/**
	 * The best match of the request's `Accept-Language` among the app's
	 * locales — the last resort, after `x-locale` and the person's locale.
	 */
	acceptedLocale?: string
	/** Tenant boundary the operation runs under, when distinct from the actor's. */
	tenantId?: string
	/**
	 * The origin address of the request that carries the operation, as the
	 * server resolved it (`@turystack/nestjs-server`); absent outside a request.
	 */
	ipAddress?: string
	/** The request's `user-agent`, cut to 512 characters; absent outside a request. */
	userAgent?: string
	/**
	 * The outside provider whose call drives the operation — `stripe` on its
	 * webhook. Set by the webhook (`contextService.set({ provider })`): what
	 * the operation publishes is then the provider's (`actor_kind: provider`),
	 * not a person's.
	 */
	provider?: string
	/**
	 * Distributed trace the operation belongs to: the W3C `traceparent` trace
	 * id or the X-Ray `Root` of the inbound request, or in Lambda the
	 * runtime's `_X_AMZN_TRACE_ID`. Absent when none of them is present.
	 */
	traceId?: string
}

/** Options for {@link ContextModule.register}. */
export type ContextModuleOptions = {
	/**
	 * Attaches `request_id`, `trace_id`, `organization_id` and `actor_id` to every
	 * line logged through `@turystack/nestjs-logger`; an absent field is left
	 * out. Defaults to `true`, and is a no-op when the logger is not installed.
	 */
	enrichLogs?: boolean
	/**
	 * Header carrying an inbound correlation id. Defaults to
	 * `'x-correlation-id'`.
	 */
	header?: string
}
