import {
	Inject,
	Injectable,
	type OnApplicationShutdown,
	type OnModuleInit,
	Optional,
} from '@nestjs/common'

import { CONTEXT_MODULE_OPTIONS } from '@/context.constants.js'
import { currentLocale } from '@/context.locale.js'
import { getCurrentContext } from '@/context.storage.js'
import { isInTest } from '@/context.test-scope.js'
import type { ContextModuleOptions, RequestContext } from '@/context.types.js'

/**
 * Feeds the operation's context to `@turystack/nestjs-logger`, so every log
 * line carries `request_id`, `trace_id`, `organization_id` and `actor_id` without
 * any caller passing them.
 *
 * The dependency points this way on purpose: the logger knows nothing about
 * this package, which keeps the two from forming a cycle. The import is lazy,
 * so an application without the logger installed is unaffected.
 */
@Injectable()
export class LogContextBridge implements OnModuleInit, OnApplicationShutdown {
	private _registered = false
	private _auditRegistered = false
	private _auditTrailRegistered = false
	private _localeRegistered = false
	private _traceRegistered = false

	constructor(
		@Optional()
		@Inject(CONTEXT_MODULE_OPTIONS)
		private readonly _options?: ContextModuleOptions,
	) {}

	async onModuleInit(): Promise<void> {
		// Content i18n reads the locale from here whatever `enrichLogs` says:
		// it is not a log concern. The reader is pushed only when the installed
		// database package knows it (an older one simply has no i18n).
		try {
			const database = (await import('@turystack/nestjs-database')) as {
				registerLocaleReader?: (
					reader: (() => string | undefined) | undefined,
				) => void
				registerTestContextReader?: (
					reader: (() => boolean) | undefined,
				) => void
			}

			if (typeof database.registerLocaleReader === 'function') {
				database.registerLocaleReader(currentLocale)
				this._localeRegistered = true
			}

			// Which rows are a test's: written marked inside one, unseen outside.
			// Never removed: the answer holds no app's state, and closing one app
			// must not leave another of the process blind to its tests.
			if (typeof database.registerTestContextReader === 'function') {
				database.registerTestContextReader(isInTest)
			}
		} catch {
			// Database not installed — nothing reads the locale or the mark there.
		}

		// What a test read is cached apart. Never removed, like the database's.
		try {
			const cache = (await import('@turystack/nestjs-cache')) as {
				registerTestContextReader?: (reader: () => boolean) => void
			}

			cache.registerTestContextReader?.(isInTest)
		} catch {
			// Cache not installed — nothing keeps what a test read.
		}

		// The audit trail's `auditActor()` reads who acts from here. Inverted
		// like the database's actor: `@turystack/nestjs-audit` never imports
		// this package, so there is no cycle, and its synchronous helper needs
		// no await. Like the locale, it is not a log concern: registered
		// whatever `enrichLogs` says.
		try {
			const audit = (await import('@turystack/nestjs-audit')) as {
				registerAuditContext?: (
					reader: (() => RequestContext | undefined) | undefined,
				) => void
			}

			if (typeof audit.registerAuditContext === 'function') {
				audit.registerAuditContext(getCurrentContext)
				this._auditTrailRegistered = true
			}
		} catch {
			// Audit trail not installed — nothing reads the actor there.
		}

		// Read at boot rather than at module definition: with the
		// `(config) => options` form the value is not known any earlier.
		if (this._options?.enrichLogs === false) {
			return
		}

		try {
			const { registerLogContext } = await import('@turystack/nestjs-logger')

			registerLogContext(() => {
				const context = getCurrentContext()

				if (!context) {
					return undefined
				}

				// The log contract (snake_case, roadmap 08): `request_id` is the
				// correlation id; the organization is the actor's, else the tenant.
				// An absent field is left out rather than written as `null`.
				const organizationId = context.actor?.organizationId ?? context.tenantId

				return {
					request_id: context.correlationId,
					...(context.traceId && {
						trace_id: context.traceId,
					}),
					...(organizationId && {
						organization_id: organizationId,
					}),
					...(context.actor && {
						actor_id: context.actor.id,
					}),
				}
			})

			this._registered = true
		} catch {
			// Logger not installed — nothing to enrich.
		}

		try {
			const { registerAuditActor } = await import('@turystack/nestjs-database')

			registerAuditActor(() => getCurrentContext()?.actor?.id)

			this._auditRegistered = true
		} catch {
			// Database not installed — nothing to stamp.
		}

		try {
			const { registerTraceContext } = await import(
				'@turystack/nestjs-observability'
			)

			registerTraceContext(() => {
				const context = getCurrentContext()

				if (!context) {
					return undefined
				}

				return {
					'turystack.correlation_id': context.correlationId,
					...(context.actor && {
						'turystack.actor_id': context.actor.id,
					}),
					...(context.tenantId && {
						'turystack.tenant_id': context.tenantId,
					}),
				}
			})

			this._traceRegistered = true
		} catch {
			// Observability not installed — nothing to attribute.
		}
	}

	async onApplicationShutdown(): Promise<void> {
		if (this._registered) {
			const { registerLogContext } = await import('@turystack/nestjs-logger')
			registerLogContext(undefined)
		}

		// Optional peers: the import sits in a try even though the flag says it
		// loaded, because a bundler resolves every literal import() up front and
		// accepts an unresolvable one only inside a try — without it, an app that
		// does not install the peer cannot be bundled at all.
		if (this._auditRegistered) {
			try {
				const { registerAuditActor } = await import(
					'@turystack/nestjs-database'
				)
				registerAuditActor(undefined)
			} catch {
				// unreachable in practice: registration proved the peer is installed
			}
		}

		if (this._auditTrailRegistered) {
			try {
				const audit = (await import('@turystack/nestjs-audit')) as {
					registerAuditContext?: (reader: undefined) => void
				}

				audit.registerAuditContext?.(undefined)
			} catch {
				// unreachable in practice: registration proved the peer is installed
			}
		}

		if (this._localeRegistered) {
			try {
				const database = (await import('@turystack/nestjs-database')) as {
					registerLocaleReader?: (reader: undefined) => void
				}

				database.registerLocaleReader?.(undefined)
			} catch {
				// unreachable in practice: registration proved the peer is installed
			}
		}

		if (this._traceRegistered) {
			try {
				const { registerTraceContext } = await import(
					'@turystack/nestjs-observability'
				)
				registerTraceContext(undefined)
			} catch {
				// unreachable in practice: registration proved the peer is installed
			}
		}
	}
}
