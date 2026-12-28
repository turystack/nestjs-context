import { LoggerService, registerLogContext } from '@turystack/nestjs-logger'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ContextService } from '@/context.service.js'
import { LogContextBridge } from '@/log-context.bridge.js'

/** The logger hands enriched args straight to its adapter, so this observes it. */
function createAdapter() {
	return {
		debug: vi.fn(),
		error: vi.fn(),
		info: vi.fn(),
		warn: vi.fn(),
	}
}

describe('LogContextBridge', () => {
	let bridge: LogContextBridge
	let adapter: ReturnType<typeof createAdapter>
	let logger: LoggerService
	let context: ContextService

	beforeEach(async () => {
		vi.spyOn(console, 'log').mockImplementation(() => undefined)
		vi.spyOn(console, 'error').mockImplementation(() => undefined)

		bridge = new LogContextBridge()
		await bridge.onModuleInit()

		adapter = createAdapter()
		logger = new LoggerService(adapter)
		context = new ContextService()
	})

	afterEach(async () => {
		registerLogContext(undefined)
		vi.restoreAllMocks()
	})

	it('attaches the correlation id as request_id without the caller passing it', () => {
		context.run(
			{
				correlationId: 'req-1',
			},
			() => {
				logger.log('Order created', {
					orderId: 'o1',
				})
			},
		)

		expect(adapter.info).toHaveBeenCalledWith('Order created', {
			order_id: 'o1',
			request_id: 'req-1',
		})
	})

	it('attaches the actor once authentication resolved it', () => {
		context.run(
			{
				correlationId: 'req-2',
			},
			() => {
				context.setActor({
					id: 'user-9',
				})
				logger.error('Order failed')
			},
		)

		expect(adapter.error).toHaveBeenCalledWith('Order failed', {
			actor_id: 'user-9',
			request_id: 'req-2',
		})
	})

	it('attaches the tenant as organization_id when the operation carries one', () => {
		context.run(
			{
				correlationId: 'req-3',
				tenantId: 'tenant-3',
			},
			() => {
				logger.warn('Quota near limit')
			},
		)

		expect(adapter.warn).toHaveBeenCalledWith('Quota near limit', {
			organization_id: 'tenant-3',
			request_id: 'req-3',
		})
	})

	it("prefers the actor's organization over the tenant", () => {
		context.run(
			{
				correlationId: 'req-6',
				tenantId: 'tenant-6',
			},
			() => {
				context.setActor({
					id: 'user-6',
					organizationId: 'org-6',
				})
				logger.log('Invoice issued')
			},
		)

		expect(adapter.info).toHaveBeenCalledWith('Invoice issued', {
			actor_id: 'user-6',
			organization_id: 'org-6',
			request_id: 'req-6',
		})
	})

	it('attaches the trace id when the operation carries one', () => {
		context.run(
			{
				correlationId: 'req-7',
				traceId: '4bf92f3577b34da6a3ce929d0e0e4736',
			},
			() => {
				logger.log('Traced')
			},
		)

		expect(adapter.info).toHaveBeenCalledWith('Traced', {
			request_id: 'req-7',
			trace_id: '4bf92f3577b34da6a3ce929d0e0e4736',
		})
	})

	it('leaves absent fields out instead of writing them empty', () => {
		context.run(
			{
				correlationId: 'req-8',
			},
			() => {
				logger.log('Bare')
			},
		)

		const fields = adapter.info.mock.calls[0]?.[1] as Record<string, unknown>

		expect(Object.keys(fields)).toEqual([
			'request_id',
		])
	})

	it('leaves a log outside an operation untouched', () => {
		logger.log('Boot complete', {
			port: 3000,
		})

		expect(adapter.info).toHaveBeenCalledWith('Boot complete', {
			port: 3000,
		})
	})

	it('survives across an await inside the operation', async () => {
		await context.run(
			{
				correlationId: 'req-4',
			},
			async () => {
				await new Promise((tick) => setTimeout(tick, 5))
				logger.debug('Still the same operation')
			},
		)

		expect(adapter.debug).toHaveBeenCalledWith('Still the same operation', {
			request_id: 'req-4',
		})
	})

	it('stops feeding the logger after shutdown', async () => {
		await bridge.onApplicationShutdown()

		context.run(
			{
				correlationId: 'req-5',
			},
			() => {
				logger.log('After shutdown', {
					orderId: 'o1',
				})
			},
		)

		expect(adapter.info).toHaveBeenCalledWith('After shutdown', {
			order_id: 'o1',
		})
	})
})
