import { Injectable } from '@nestjs/common'

import { currentLocale } from '@/context.locale.js'
import { getCurrentContext, runWithContext } from '@/context.storage.js'
import { isInTest } from '@/context.test-scope.js'
import type { RequestActor, RequestContext } from '@/context.types.js'

/**
 * Reads and opens the context of the operation in flight.
 *
 * @example
 * ```ts
 * @Injectable()
 * export class CancelOrderUseCase {
 *   constructor(private readonly context: ContextService) {}
 *
 *   async execute(input: CancelOrderInput) {
 *     const { correlationId } = this.context.require()
 *   }
 * }
 * ```
 */
@Injectable()
export class ContextService {
	/** Returns the current context, or `undefined` outside an operation. */
	get(): RequestContext | undefined {
		return getCurrentContext()
	}

	/**
	 * Returns the current context.
	 * @throws When called outside an operation — the entrypoint failed to open a scope.
	 */
	require(): RequestContext {
		const context = getCurrentContext()

		if (!context) {
			throw new Error(
				'[ContextService] no context in flight — the entrypoint must open one via run() or @WithContext()',
			)
		}

		return context
	}

	/** Correlation id of the operation in flight, when there is one. */
	correlationId(): string | undefined {
		return getCurrentContext()?.correlationId
	}

	/**
	 * Runs `callback` inside a fresh context. A missing `correlationId` is
	 * generated, so an entrypoint never has to invent one.
	 */
	run<T>(context: Partial<RequestContext>, callback: () => T): T {
		return runWithContext(context, callback)
	}

	/**
	 * Merges fields into the context in flight.
	 *
	 * Exists because the context is filled in stages: the entrypoint knows the
	 * correlation id, and authentication only later knows the actor.
	 *
	 * No-op outside an operation.
	 */
	set(patch: Partial<Omit<RequestContext, 'correlationId'>>): void {
		const context = getCurrentContext()

		if (!context) {
			return
		}

		Object.assign(context, patch)
	}

	/**
	 * The locale of the operation: the request's, else the signed-in
	 * person's (`actor.locale`). `undefined` when neither is known.
	 */
	locale(): string | undefined {
		return currentLocale()
	}

	/** Whether the operation belongs to a test ({@link runInTest}). */
	isTest(): boolean {
		return isInTest()
	}

	/** Convenience for the most common {@link set}: attaching the authenticated actor. */
	setActor(actor: RequestActor): void {
		this.set({
			actor,
		})
	}
}
