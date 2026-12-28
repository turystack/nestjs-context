import type { DynamicModule } from '@nestjs/common'
import { ConfigService } from '@turystack/nestjs-config'

import { ClockService } from '@/clock.service.js'
import {
	CONTEXT_MODULE_OPTIONS,
	CORRELATION_ID_HEADER,
} from '@/context.constants.js'
import { ContextService } from '@/context.service.js'
import type { ContextModuleOptions } from '@/context.types.js'
import { LogContextBridge } from '@/log-context.bridge.js'

/**
 * Registers the request context for the whole app.
 *
 * Global by design: the context is read by logging, tracing, auditing and
 * publishing, so requiring every module to import it would be noise.
 *
 * Options accept a plain object or a `(config) => options` factory that
 * receives the `ConfigService` from `@turystack/nestjs-config` at boot
 * (requires `ConfigModule` to be registered).
 *
 * @example
 * ```ts
 * @Module({
 *   imports: [ContextModule.register()],
 * })
 * export class AppModule {}
 * ```
 */
export class ContextModule {
	static register(
		options:
			| ContextModuleOptions
			| ((config: ConfigService) => ContextModuleOptions) = {},
	): DynamicModule {
		return {
			exports: [
				ClockService,
				ContextService,
				CONTEXT_MODULE_OPTIONS,
			],
			global: true,
			module: ContextModule,
			providers: [
				ClockService,
				ContextService,
				{
					inject: [
						{
							optional: true,
							token: ConfigService,
						},
					],
					provide: CONTEXT_MODULE_OPTIONS,
					useFactory: (config?: ConfigService) => {
						const resolved = ContextModule._resolveOptions(options, config)

						return {
							enrichLogs: resolved.enrichLogs ?? true,
							header: resolved.header ?? CORRELATION_ID_HEADER,
						} satisfies ContextModuleOptions
					},
				},
				LogContextBridge,
			],
		}
	}

	private static _resolveOptions(
		optionsOrFactory:
			| ContextModuleOptions
			| ((config: ConfigService) => ContextModuleOptions),
		config?: ConfigService,
	): ContextModuleOptions {
		if (typeof optionsOrFactory !== 'function') {
			return optionsOrFactory
		}

		if (!config) {
			throw new Error(
				'[ContextModule] register((config) => ...) requires ConfigModule (@turystack/nestjs-config) to be registered',
			)
		}

		return optionsOrFactory(config)
	}
}
