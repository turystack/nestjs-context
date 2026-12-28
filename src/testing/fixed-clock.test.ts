import { describe, expect, it } from 'vitest'

import { ClockService } from '@/clock.service.js'

import { fixedClock } from '@/testing/fixed-clock.js'

const now = new Date('2026-09-07T09:41:33.000Z')

describe('fixedClock', () => {
	it('is a ClockService, so it answers every method the real clock has', () => {
		const methods = Object.getOwnPropertyNames(ClockService.prototype).filter(
			(name) => name !== 'constructor',
		)

		expect(fixedClock(now)).toBeInstanceOf(ClockService)
		// A method added to the clock lands here, and the cases below must cover it.
		expect(methods.sort()).toEqual([
			'in',
			'now',
			'timestamp',
		])
	})

	it('reads now as the instant given, every call', () => {
		const clock = fixedClock(now)

		expect(clock.now()).toEqual(now)
		expect(clock.now()).toEqual(now)
	})

	it('reads timestamp as the same instant in milliseconds', () => {
		expect(fixedClock(now).timestamp()).toBe(now.getTime())
	})

	it('reads in as that many milliseconds from the instant given', () => {
		const clock = fixedClock(now)

		expect(clock.in(60_000)).toEqual(new Date('2026-09-07T09:42:33.000Z'))
		expect(clock.in(-1_000)).toEqual(new Date('2026-09-07T09:41:32.000Z'))
	})

	it('does not move when a reading, or the date it was given, is mutated', () => {
		const given = new Date(now)
		const clock = fixedClock(given)

		clock.now().setFullYear(1999)
		given.setFullYear(1999)

		expect(clock.now()).toEqual(now)
	})

	it('refuses an invalid date rather than reading NaN', () => {
		expect(() => fixedClock(new Date('not a date'))).toThrow(RangeError)
	})
})
