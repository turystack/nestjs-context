import { afterEach, describe, expect, it, vi } from 'vitest'

const database = vi.hoisted(() => ({
	registerAuditActor: vi.fn(),
	registerLocaleReader: vi.fn(),
}))

vi.mock('@turystack/nestjs-database', () => database)

import { currentLocale } from '@/context.locale.js'
import { ContextService } from '@/context.service.js'
import { runWithContext } from '@/context.storage.js'
import { LogContextBridge } from '@/log-context.bridge.js'

describe('currentLocale', () => {
	it('is undefined outside an operation', () => {
		expect(currentLocale()).toBeUndefined()
	})

	it("is the request's locale", () => {
		runWithContext(
			{
				locale: 'fr',
			},
			() => {
				expect(currentLocale()).toBe('fr')
			},
		)
	})

	it("falls back to the signed-in person's locale when the request names none", () => {
		runWithContext(
			{
				actor: {
					id: 'u1',
					locale: 'de',
				},
			},
			() => {
				expect(currentLocale()).toBe('de')
			},
		)
	})

	it("prefers the request's locale over the person's", () => {
		runWithContext(
			{
				actor: {
					id: 'u1',
					locale: 'de',
				},
				locale: 'es',
			},
			() => {
				expect(currentLocale()).toBe('es')
				expect(new ContextService().locale()).toBe('es')
			},
		)
	})

	it("prefers the person's locale over the browser's, which is the last resort", () => {
		runWithContext(
			{
				acceptedLocale: 'fr',
				actor: {
					id: 'u1',
					locale: 'de',
				},
			},
			() => {
				expect(currentLocale()).toBe('de')
			},
		)
		runWithContext(
			{
				acceptedLocale: 'fr',
			},
			() => {
				expect(currentLocale()).toBe('fr')
			},
		)
	})

	it('is undefined in an operation that knows no locale', () => {
		runWithContext({}, () => {
			expect(new ContextService().locale()).toBeUndefined()
		})
	})
})

describe('LogContextBridge — locale reader', () => {
	afterEach(() => {
		vi.clearAllMocks()
	})

	it('pushes currentLocale into the database package and removes it on shutdown', async () => {
		const bridge = new LogContextBridge()

		await bridge.onModuleInit()

		expect(database.registerLocaleReader).toHaveBeenCalledWith(currentLocale)

		await bridge.onApplicationShutdown()

		expect(database.registerLocaleReader).toHaveBeenLastCalledWith(undefined)
	})

	it('registers the locale reader even when log enrichment is off', async () => {
		const bridge = new LogContextBridge({
			enrichLogs: false,
		})

		await bridge.onModuleInit()

		expect(database.registerLocaleReader).toHaveBeenCalledWith(currentLocale)
		expect(database.registerAuditActor).not.toHaveBeenCalled()
	})
})

describe('LogContextBridge — audit actor reader', () => {
	afterEach(() => {
		vi.clearAllMocks()
	})

	it('hands the database package the actor of the operation in flight', async () => {
		const bridge = new LogContextBridge()

		await bridge.onModuleInit()

		const reader = database.registerAuditActor.mock.calls[0]?.[0]

		expect(
			runWithContext(
				{
					actor: {
						id: 'usr_1',
					},
				},
				() => reader(),
			),
		).toBe('usr_1')
		expect(runWithContext({}, () => reader())).toBeUndefined()
		expect(reader()).toBeUndefined()

		await bridge.onApplicationShutdown()

		expect(database.registerAuditActor).toHaveBeenLastCalledWith(undefined)
	})
})
