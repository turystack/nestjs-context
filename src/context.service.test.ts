import { Test } from '@nestjs/testing'
import { beforeEach, describe, expect, it } from 'vitest'

import { ContextService } from '@/context.service.js'

describe('ContextService', () => {
	let service: ContextService

	beforeEach(async () => {
		const moduleRef = await Test.createTestingModule({
			providers: [
				ContextService,
			],
		}).compile()

		service = moduleRef.get<ContextService>(ContextService)
	})

	describe('outside an operation', () => {
		it('returns undefined from get', () => {
			expect(service.get()).toBeUndefined()
		})

		it('returns undefined from correlationId', () => {
			expect(service.correlationId()).toBeUndefined()
		})

		it('throws from require', () => {
			expect(() => service.require()).toThrow('no context in flight')
		})

		it('ignores set instead of throwing', () => {
			expect(() =>
				service.set({
					tenantId: 'tenant-1',
				}),
			).not.toThrow()
		})
	})

	describe('run', () => {
		it('generates a correlation id when the caller has none', () => {
			service.run({}, () => {
				expect(service.require().correlationId).toMatch(/[0-9a-f-]{36}/)
			})
		})

		it('keeps an inbound correlation id', () => {
			service.run(
				{
					correlationId: 'inbound-1',
				},
				() => {
					expect(service.correlationId()).toBe('inbound-1')
				},
			)
		})

		it('closes the scope when the callback returns', () => {
			service.run(
				{
					correlationId: 'inbound-1',
				},
				() => undefined,
			)

			expect(service.get()).toBeUndefined()
		})

		it('keeps sibling operations isolated', async () => {
			const seen: string[] = []

			await Promise.all([
				new Promise<void>((resolve) => {
					service.run(
						{
							correlationId: 'a',
						},
						async () => {
							await new Promise((tick) => setTimeout(tick, 10))
							seen.push(service.require().correlationId)
							resolve()
						},
					)
				}),
				new Promise<void>((resolve) => {
					service.run(
						{
							correlationId: 'b',
						},
						async () => {
							seen.push(service.require().correlationId)
							resolve()
						},
					)
				}),
			])

			expect(seen.sort()).toEqual([
				'a',
				'b',
			])
		})

		it('survives an await inside the callback', async () => {
			await service.run(
				{
					correlationId: 'async-1',
				},
				async () => {
					await new Promise((tick) => setTimeout(tick, 5))

					expect(service.correlationId()).toBe('async-1')
				},
			)
		})
	})

	describe('set', () => {
		it('merges the actor resolved after authentication', () => {
			service.run(
				{
					correlationId: 'req-1',
				},
				() => {
					service.setActor({
						id: 'user-1',
						organizationId: 'org-1',
					})

					expect(service.require().actor).toEqual({
						id: 'user-1',
						organizationId: 'org-1',
					})
					expect(service.require().correlationId).toBe('req-1')
				},
			)
		})

		it('is visible to code deeper in the same operation', async () => {
			await service.run(
				{
					correlationId: 'req-2',
				},
				async () => {
					service.set({
						tenantId: 'tenant-9',
					})

					await new Promise((tick) => setTimeout(tick, 5))

					expect(service.require().tenantId).toBe('tenant-9')
				},
			)
		})
	})
})
