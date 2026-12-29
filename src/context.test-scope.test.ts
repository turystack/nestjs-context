import { afterEach, describe, expect, it, vi } from 'vitest'

import { ContextService } from '@/context.service.js'
import { runWithContext } from '@/context.storage.js'
import { currentTest, isInTest, runInTest } from '@/context.test-scope.js'
import { LogContextBridge } from '@/log-context.bridge.js'

const database = vi.hoisted(() => ({
	reader: undefined as (() => boolean) | undefined,
}))

const cache = vi.hoisted(() => ({
	reader: undefined as (() => boolean) | undefined,
}))

vi.mock('@turystack/nestjs-cache', () => ({
	registerTestContextReader: (reader: (() => boolean) | undefined) => {
		cache.reader = reader
	},
}))

vi.mock('@turystack/nestjs-database', () => ({
	registerAuditActor: () => undefined,
	registerLocaleReader: () => undefined,
	registerTestContextReader: (reader: (() => boolean) | undefined) => {
		database.reader = reader
	},
}))

describe('runInTest', () => {
	it('marks the operation, awaited calls included, and nothing outside it', async () => {
		expect(isInTest()).toBe(false)
		expect(currentTest()).toBeUndefined()

		await runInTest(
			{
				runId: 'run-1',
			},
			async () => {
				await Promise.resolve()

				expect(isInTest()).toBe(true)
				expect(currentTest()).toEqual({
					runId: 'run-1',
				})
			},
		)

		expect(isInTest()).toBe(false)
	})

	it('survives a fresh context opened inside it', () => {
		runInTest(
			{
				runId: 'run-1',
			},
			() =>
				runWithContext({}, () => {
					expect(currentTest()?.runId).toBe('run-1')
				}),
		)
	})

	it('keeps the outer run when the inner scope names none, and takes the one it names', () => {
		runInTest(
			{
				runId: 'run-1',
			},
			() => {
				runInTest({}, () => expect(currentTest()?.runId).toBe('run-1'))
				runInTest(
					{
						runId: 'run-2',
					},
					() => expect(currentTest()?.runId).toBe('run-2'),
				)
			},
		)
	})

	it('is a test with no run when only the mark is known', () => {
		runInTest({}, () => {
			expect(isInTest()).toBe(true)
			expect(currentTest()).toEqual({})
		})
	})

	it('is answered by the service too', () => {
		const contextService = new ContextService()

		expect(contextService.isTest()).toBe(false)
		runInTest({}, () => expect(contextService.isTest()).toBe(true))
	})
})

describe('LogContextBridge — the database and the cache read the mark from here', () => {
	afterEach(() => {
		database.reader = undefined
		cache.reader = undefined
	})

	it.each([
		true,
		false,
	])(
		'registers the reader with enrichLogs %s, and keeps it when the app closes',
		async (enrichLogs) => {
			const bridge = new LogContextBridge({
				enrichLogs,
			})

			await bridge.onModuleInit()

			expect(database.reader?.()).toBe(false)
			runInTest({}, () => expect(database.reader?.()).toBe(true))

			await bridge.onApplicationShutdown()

			runInTest({}, () => {
				expect(database.reader?.()).toBe(true)
				expect(cache.reader?.()).toBe(true)
			})
		},
	)
})
