import { Test } from '@nestjs/testing'
import { ConfigModule, defineConfigSchema } from '@turystack/nestjs-config'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { CONTEXT_MODULE_OPTIONS } from '@/context.constants.js'
import { ContextModule } from '@/context.module.js'
import { ContextService } from '@/context.service.js'
import type { ContextModuleOptions } from '@/context.types.js'

const schema = defineConfigSchema({
	CORRELATION_HEADER: z.string(),
})

afterEach(() => {
	vi.unstubAllEnvs()
})

describe('ContextModule.register', () => {
	it('registers with no options at all', async () => {
		const moduleRef = await Test.createTestingModule({
			imports: [
				ContextModule.register(),
			],
		}).compile()

		expect(moduleRef.get(ContextService)).toBeInstanceOf(ContextService)
	})

	it('applies the default header', async () => {
		const moduleRef = await Test.createTestingModule({
			imports: [
				ContextModule.register(),
			],
		}).compile()

		expect(
			moduleRef.get<ContextModuleOptions>(CONTEXT_MODULE_OPTIONS).header,
		).toBe('x-correlation-id')
	})

	it('accepts a plain options object', async () => {
		const moduleRef = await Test.createTestingModule({
			imports: [
				ContextModule.register({
					header: 'x-request-id',
				}),
			],
		}).compile()

		expect(
			moduleRef.get<ContextModuleOptions>(CONTEXT_MODULE_OPTIONS).header,
		).toBe('x-request-id')
	})

	it('accepts a (config) => options factory, like every other module', async () => {
		vi.stubEnv('CORRELATION_HEADER', 'x-trace-id')

		const moduleRef = await Test.createTestingModule({
			imports: [
				ConfigModule.register({
					schema,
				}),
				ContextModule.register((config) => ({
					header: config.get('CORRELATION_HEADER') as string,
				})),
			],
		}).compile()

		expect(
			moduleRef.get<ContextModuleOptions>(CONTEXT_MODULE_OPTIONS).header,
		).toBe('x-trace-id')
	})

	it('says what is missing when the factory form has no ConfigModule', async () => {
		await expect(
			Test.createTestingModule({
				imports: [
					ContextModule.register(() => ({
						header: 'x-trace-id',
					})),
				],
			}).compile(),
		).rejects.toThrow('requires ConfigModule')
	})

	it('is global, so consumers do not import it everywhere', () => {
		expect(ContextModule.register().global).toBe(true)
	})
})
