import { completeContext, contextStorage } from '@/context.storage.js'
import type { RequestContext } from '@/context.types.js'

/**
 * Seeds the context from the decorated method's own arguments — the envelope of
 * a queue message, for instance, where the correlation id of the publisher
 * travels along.
 */
export type ContextSeed = (
	...methodArguments: never[]
) => Partial<RequestContext> | undefined

/**
 * Opens a context around an entrypoint that is not an HTTP request: a queue
 * handler, a scheduled tick, a CLI command.
 *
 * Reuses the context already in flight when there is one, so nesting never
 * severs the chain.
 *
 * @example
 * ```ts
 * @Handler('eventbridge-sqs', { event: PaymentRequested })
 * export class ProcessPaymentHandler {
 *   @WithContext((event: PaymentRequested) => ({ correlationId: event.correlation_id }))
 *   async execute(event: PaymentRequested) { ... }
 * }
 * ```
 */
export function WithContext(seed?: ContextSeed) {
	return (
		_target: object,
		_propertyKey: string | symbol,
		descriptor: PropertyDescriptor,
	): PropertyDescriptor => {
		const original = descriptor.value as (
			...methodArguments: unknown[]
		) => unknown

		descriptor.value = function (this: unknown, ...methodArguments: unknown[]) {
			const hasContext = contextStorage.getStore() !== undefined

			if (hasContext) {
				return original.apply(this, methodArguments)
			}

			const resolved = seed?.(...(methodArguments as never[])) ?? {}

			return contextStorage.run(completeContext(resolved), () =>
				original.apply(this, methodArguments),
			)
		}

		return descriptor
	}
}
