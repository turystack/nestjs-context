import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'

import { traceIdFromEnvironment } from '@/context.trace.js'
import type { RequestContext } from '@/context.types.js'

/**
 * Storage backing {@link ContextService}.
 *
 * Declared at module scope so every consumer in the process shares one store —
 * the context has to survive across injectables, not per-instance.
 */
export const contextStorage = new AsyncLocalStorage<RequestContext>()

/** Returns the context of the operation in flight, or `undefined` outside one. */
export function getCurrentContext(): RequestContext | undefined {
	return contextStorage.getStore()
}

/** Generates a correlation id for an operation that arrived without one. */
export function createCorrelationId(): string {
	return randomUUID()
}

/**
 * Fills what an entrypoint may leave out: a correlation id is generated, and
 * the trace id falls back to the one the Lambda runtime exposes. An absent
 * trace id stays absent — the key is never written as `undefined`.
 */
export function completeContext(
	context: Partial<RequestContext>,
): RequestContext {
	const { traceId = traceIdFromEnvironment(), ...rest } = context

	return {
		...rest,
		correlationId: rest.correlationId ?? createCorrelationId(),
		...(traceId && {
			traceId,
		}),
	}
}

/**
 * Runs `callback` inside a fresh context, generating a correlation id when the
 * caller has none.
 *
 * Standalone so an entrypoint that is not a Nest provider — an express
 * middleware, a lambda wrapper — can open a scope without resolving
 * {@link ContextService} from the container.
 */
export function runWithContext<T>(
	context: Partial<RequestContext>,
	callback: () => T,
): T {
	return contextStorage.run(completeContext(context), callback)
}
