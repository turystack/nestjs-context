import { afterEach, describe, expect, it, vi } from 'vitest'

import { ContextService } from '@/context.service.js'
import { LogContextBridge } from '@/log-context.bridge.js'

const trace = vi.hoisted(() => ({
	reader: undefined as (() => unknown) | undefined,
	registerTraceContext: vi.fn((reader: (() => unknown) | undefined) => {
		trace.reader = reader
	}),
}))

vi.mock('@turystack/nestjs-observability', () => ({
	registerTraceContext: trace.registerTraceContext,
}))

describe('LogContextBridge — every span says who and which request', () => {
	afterEach(() => {
		trace.registerTraceContext.mockClear()
		trace.reader = undefined
	})

	it('hands the correlation id, the actor and the tenant of the context in flight', async () => {
		const bridge = new LogContextBridge()
		await bridge.onModuleInit()

		const seen = new ContextService().run(
			{
				actor: {
					id: 'usr_1',
				},
				correlationId: 'req-1',
				tenantId: 'org_1',
			},
			() => trace.reader?.(),
		)

		expect(seen).toEqual({
			'turystack.actor_id': 'usr_1',
			'turystack.correlation_id': 'req-1',
			'turystack.tenant_id': 'org_1',
		})

		await bridge.onApplicationShutdown()
	})

	it('leaves out the actor and the tenant nobody resolved', async () => {
		const bridge = new LogContextBridge()
		await bridge.onModuleInit()

		const seen = new ContextService().run(
			{
				correlationId: 'req-1',
			},
			() => trace.reader?.(),
		)

		expect(seen).toEqual({
			'turystack.correlation_id': 'req-1',
		})

		await bridge.onApplicationShutdown()
	})

	it('has nothing to say outside an operation, and unregisters on shutdown', async () => {
		const bridge = new LogContextBridge()
		await bridge.onModuleInit()

		expect(trace.reader?.()).toBeUndefined()

		await bridge.onApplicationShutdown()

		expect(trace.registerTraceContext).toHaveBeenLastCalledWith(undefined)
	})
})
