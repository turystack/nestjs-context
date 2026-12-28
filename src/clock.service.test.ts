import { describe, expect, it, vi } from 'vitest'

import { ClockService } from '@/clock.service.js'

/**
 * The seam itself.
 *
 * There is little logic to test here and that is the point: the value of this
 * class is that a use case can be handed a clock that does not move. What is
 * worth checking is that the three readings agree with each other, because a
 * caller mixing `now()` and `timestamp()` in one operation would otherwise be
 * reasoning about two different instants.
 */
describe('ClockService', () => {
	it('reads the same instant through every accessor', () => {
		vi.useFakeTimers()
		vi.setSystemTime(new Date('2026-09-07T12:00:00.000Z'))

		const clock = new ClockService()

		expect(clock.now().toISOString()).toBe('2026-09-07T12:00:00.000Z')
		expect(clock.timestamp()).toBe(Date.parse('2026-09-07T12:00:00.000Z'))
		expect(clock.in(60_000).toISOString()).toBe('2026-09-07T12:01:00.000Z')

		vi.useRealTimers()
	})

	it('can be replaced by anything with a now(), which is why it exists', () => {
		const frozen = {
			in: (milliseconds: number) => new Date(1_000 + milliseconds),
			now: () => new Date(1_000),
			timestamp: () => 1_000,
		} satisfies ClockService

		expect(frozen.now().getTime()).toBe(1_000)
	})
})
