import { ClockService } from '@/clock.service.js'

/**
 * A clock stopped at one instant.
 *
 * A subclass rather than an object literal cast to `ClockService`: it answers
 * every method the real clock has, because every other method reads `now()`,
 * and a method added to the clock later is answered too instead of being
 * `undefined` in a spec that never listed it.
 */
class FixedClockService extends ClockService {
	constructor(private readonly instant: number) {
		super()
	}

	/** A new `Date` each call, as the real clock: mutating one moves nothing. */
	override now(): Date {
		return new Date(this.instant)
	}
}

/**
 * The clock a spec hands a use case: `now()`, `timestamp()` and `in()` all
 * read the instant given, every call.
 *
 * `now()` returns a copy, so assert with `toEqual(now)`, not `toBe(now)`.
 *
 * @example
 * ```ts
 * const now = new Date('2026-09-07T09:41:33.000Z')
 * const signIn = new SignIn(userRepository, fixedClock(now))
 * ```
 */
export function fixedClock(now: Date): ClockService {
	const instant = now.getTime()

	const isInvalidInstant = Number.isNaN(instant)

	if (isInvalidInstant) {
		throw new RangeError('fixedClock needs a valid date')
	}

	return new FixedClockService(instant)
}
