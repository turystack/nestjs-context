import { afterEach, describe, expect, it, vi } from 'vitest'

import { ContextService } from '@/context.service.js'
import { LogContextBridge } from '@/log-context.bridge.js'

/**
 * `@turystack/nestjs-audit` is not installed here (it reads this package
 * through `@turystack/nestjs-events`): the module is stood in for, with the
 * one function the bridge calls.
 */
const audit = vi.hoisted(() => ({
	reader: undefined as (() => unknown) | undefined,
	registerAuditContext: vi.fn((reader: (() => unknown) | undefined) => {
		audit.reader = reader
	}),
}))

vi.mock('@turystack/nestjs-audit', () => ({
	registerAuditContext: audit.registerAuditContext,
}))

describe('LogContextBridge — the audit trail reads who acts from here', () => {
	afterEach(() => {
		audit.registerAuditContext.mockClear()
		audit.reader = undefined
	})

	it('registers a reader of the context in flight, actor, session, client, address and agent included', async () => {
		const bridge = new LogContextBridge()
		await bridge.onModuleInit()
		const context = new ContextService()

		const seen = context.run(
			{
				actor: {
					client: 'console',
					id: 'usr_1',
					kind: 'operator',
					sessionId: 'ses_1',
				},
				correlationId: 'req-1',
				ipAddress: '189.40.12.80',
				userAgent: 'Mozilla/5.0',
			},
			() => audit.reader?.(),
		)

		expect(audit.registerAuditContext).toHaveBeenCalledTimes(1)
		expect(seen).toMatchObject({
			actor: {
				client: 'console',
				id: 'usr_1',
				kind: 'operator',
				sessionId: 'ses_1',
			},
			correlationId: 'req-1',
			ipAddress: '189.40.12.80',
			userAgent: 'Mozilla/5.0',
		})
		expect(audit.reader?.()).toBeUndefined()

		await bridge.onApplicationShutdown()
	})

	it('unregisters on shutdown', async () => {
		const bridge = new LogContextBridge()
		await bridge.onModuleInit()
		await bridge.onApplicationShutdown()

		expect(audit.registerAuditContext).toHaveBeenLastCalledWith(undefined)
		expect(audit.reader).toBeUndefined()
	})

	it('registers even when the logs are not enriched: auditing is not a log concern', async () => {
		const bridge = new LogContextBridge({
			enrichLogs: false,
		})
		await bridge.onModuleInit()

		expect(audit.registerAuditContext).toHaveBeenCalledTimes(1)
		await bridge.onApplicationShutdown()
	})
})
