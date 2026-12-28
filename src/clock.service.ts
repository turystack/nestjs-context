import { Injectable } from '@nestjs/common'

/**
 * The clock, as a dependency.
 *
 * `ARC-TOP-7` says business code never reads the current time from the runtime,
 * and `grit:no-ambient-clock` enforces it — every `new Date()` and `Date.now()`
 * in a product's own source is a finding. The rule is right and it left nothing
 * to inject: reading the clock has to happen somewhere, and that somewhere
 * should be a seam a test can replace, not a call buried in a use case.
 *
 * This is that seam. It lives in a library rather than in the application for a
 * mechanical reason too: the gate runs over the product's source, so the one
 * legitimate call has to be outside it.
 *
 * @example
 * ```ts
 * @Injectable()
 * export class ExpireSession {
 *   constructor(private readonly clock: ClockService) {}
 *
 *   execute(session: Session): boolean {
 *     return session.expiresAt <= this.clock.now()
 *   }
 * }
 * ```
 *
 * In a test, hand the use case a clock that does not move:
 *
 * ```ts
 * import { fixedClock } from '@turystack/nestjs-context/testing'
 *
 * const clock = fixedClock(new Date('2026-01-01T00:00:00Z'))
 * ```
 */
@Injectable()
export class ClockService {
	/** The instant this call happens. */
	now(): Date {
		return new Date()
	}

	/** The same instant in milliseconds, for arithmetic that does not need a `Date`. */
	timestamp(): number {
		return this.now().getTime()
	}

	/** An instant a number of milliseconds from now — an expiry, typically. */
	in(milliseconds: number): Date {
		return new Date(this.timestamp() + milliseconds)
	}
}
