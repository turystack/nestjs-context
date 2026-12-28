import { getCurrentContext } from '@/context.storage.js'

/**
 * The locale of the operation in flight: the one the request named
 * (`x-locale`), else the signed-in person's (`actor.locale`, set by
 * authentication), else the browser's (`Accept-Language`). `undefined` when
 * none is known — content then reads as its reference text.
 *
 * The value is what the entrypoint stored: the server normalizes and checks
 * it against the app's locales before it gets here.
 *
 * @example
 * ```ts
 * import { currentLocale } from '@turystack/nestjs-context'
 *
 * const locale = currentLocale() // 'pt-br'
 * ```
 */
export function currentLocale(): string | undefined {
	const context = getCurrentContext()

	return context?.locale ?? context?.actor?.locale ?? context?.acceptedLocale
}
