import { describe, expect, it } from 'vitest'

import { getCurrentContext } from '@/context.storage.js'
import { WithContext } from '@/with-context.decorator.js'

/** A payload off the wire: snake_case, like every key on it. */
type Envelope = {
	correlation_id?: string
	order_id: string
}

class PaymentHandler {
	@WithContext()
	plain(): string | undefined {
		return getCurrentContext()?.correlationId
	}

	@WithContext((event: Envelope) => ({
		correlationId: event.correlation_id,
	}))
	seeded(_event: Envelope): string | undefined {
		return getCurrentContext()?.correlationId
	}

	@WithContext((event: Envelope) => ({
		correlationId: event.correlation_id,
	}))
	async nested(event: Envelope): Promise<string | undefined> {
		return this.seeded({
			order_id: event.order_id,
		})
	}
}

describe('WithContext', () => {
	const handler = new PaymentHandler()

	it('opens a context with a generated correlation id', () => {
		expect(handler.plain()).toMatch(/[0-9a-f-]{36}/)
	})

	it('seeds the correlation id carried by the envelope', () => {
		expect(
			handler.seeded({
				correlation_id: 'from-publisher',
				order_id: 'order-1',
			}),
		).toBe('from-publisher')
	})

	it('generates one when the envelope carries none', () => {
		expect(
			handler.seeded({
				order_id: 'order-1',
			}),
		).toMatch(/[0-9a-f-]{36}/)
	})

	it('reuses the context in flight instead of severing the chain', async () => {
		await expect(
			handler.nested({
				correlation_id: 'outer',
				order_id: 'order-1',
			}),
		).resolves.toBe('outer')
	})

	it('closes the scope when the method returns', () => {
		handler.plain()

		expect(getCurrentContext()).toBeUndefined()
	})
})
