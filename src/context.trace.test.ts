import { afterEach, describe, expect, it, vi } from 'vitest'

import { AMZN_TRACE_ID_ENV } from '@/context.constants.js'
import { getCurrentContext, runWithContext } from '@/context.storage.js'
import {
	traceIdFromAmznTraceId,
	traceIdFromEnvironment,
	traceIdFromHeaders,
	traceIdFromTraceparent,
} from '@/context.trace.js'
import { WithContext } from '@/with-context.decorator.js'

const W3C_TRACE_ID = '4bf92f3577b34da6a3ce929d0e0e4736'
const TRACEPARENT = `00-${W3C_TRACE_ID}-00f067aa0ba902b7-01`
const XRAY_ROOT = '1-5759e988-bd862e3fe1be46a994272793'
const XRAY = `Root=${XRAY_ROOT};Parent=53995c3f42cd8ad8;Sampled=1`

describe('traceIdFromTraceparent', () => {
	it('returns the trace id field', () => {
		expect(traceIdFromTraceparent(TRACEPARENT)).toBe(W3C_TRACE_ID)
	})

	it('accepts a later version that appends fields after a dash', () => {
		expect(
			traceIdFromTraceparent(`01-${W3C_TRACE_ID}-00f067aa0ba902b7-01-abc`),
		).toBe(W3C_TRACE_ID)
	})

	it.each([
		[
			'missing',
			undefined,
		],
		[
			'malformed',
			'not-a-traceparent',
		],
		[
			'all zeros',
			`00-${'0'.repeat(32)}-00f067aa0ba902b7-01`,
		],
		[
			'version ff',
			`ff-${W3C_TRACE_ID}-00f067aa0ba902b7-01`,
		],
		[
			'junk trails the flags',
			`${TRACEPARENT}"}<script>`,
		],
		[
			'version 00 carries extra fields',
			`${TRACEPARENT}-extra`,
		],
		[
			'the parent id is all zeros',
			`00-${W3C_TRACE_ID}-${'0'.repeat(16)}-01`,
		],
	])('returns undefined when %s', (_case, value) => {
		expect(traceIdFromTraceparent(value)).toBeUndefined()
	})
})

describe('traceIdFromAmznTraceId', () => {
	it('returns the Root, wherever it sits', () => {
		expect(traceIdFromAmznTraceId(XRAY)).toBe(XRAY_ROOT)
		expect(traceIdFromAmznTraceId(`Self=1-abc;Root=${XRAY_ROOT}`)).toBe(
			XRAY_ROOT,
		)
	})

	it.each([
		[
			'markup',
			'Root=<script>alert(1)</script>;Sampled=1',
		],
		[
			'an oversized value',
			`Root=${'a'.repeat(8000)}`,
		],
		[
			'a short id',
			'Root=1-abc',
		],
		[
			'trailing junk',
			`Root=${XRAY_ROOT}x`,
		],
		[
			'an empty Root',
			'Root=;Sampled=1',
		],
	])('rejects a Root that is %s', (_case, value) => {
		expect(traceIdFromAmznTraceId(value)).toBeUndefined()
	})

	it('accepts a well-formed Root surrounded by spaces', () => {
		expect(traceIdFromAmznTraceId(` Root = ${XRAY_ROOT} ;Sampled=1`)).toBe(
			XRAY_ROOT,
		)
	})

	it('returns undefined without a Root', () => {
		expect(traceIdFromAmznTraceId('Parent=53995c3f42cd8ad8')).toBeUndefined()
		expect(traceIdFromAmznTraceId(undefined)).toBeUndefined()
	})
})

describe('traceIdFromHeaders', () => {
	it('prefers traceparent over x-amzn-trace-id', () => {
		expect(
			traceIdFromHeaders({
				traceparent: TRACEPARENT,
				'x-amzn-trace-id': XRAY,
			}),
		).toBe(W3C_TRACE_ID)
	})

	it('falls back to x-amzn-trace-id, first value when repeated', () => {
		expect(
			traceIdFromHeaders({
				traceparent: 'garbage',
				'x-amzn-trace-id': [
					XRAY,
					'Root=1-other',
				],
			}),
		).toBe(XRAY_ROOT)
	})

	it('returns undefined when neither header is present', () => {
		expect(traceIdFromHeaders({})).toBeUndefined()
	})
})

describe('the Lambda fallback', () => {
	afterEach(() => {
		vi.unstubAllEnvs()
	})

	it('reads _X_AMZN_TRACE_ID', () => {
		expect(
			traceIdFromEnvironment({
				[AMZN_TRACE_ID_ENV]: XRAY,
			}),
		).toBe(XRAY_ROOT)
	})

	it('fills the trace id of a scope opened without one', () => {
		vi.stubEnv(AMZN_TRACE_ID_ENV, XRAY)

		expect(runWithContext({}, () => getCurrentContext()?.traceId)).toBe(
			XRAY_ROOT,
		)
	})

	it('fills it for an event handler opened by @WithContext', () => {
		vi.stubEnv(AMZN_TRACE_ID_ENV, XRAY)

		class Handler {
			@WithContext()
			execute(): string | undefined {
				return getCurrentContext()?.traceId
			}
		}

		expect(new Handler().execute()).toBe(XRAY_ROOT)
	})

	it('keeps the trace id the entrypoint passed', () => {
		vi.stubEnv(AMZN_TRACE_ID_ENV, XRAY)

		expect(
			runWithContext(
				{
					traceId: W3C_TRACE_ID,
				},
				() => getCurrentContext()?.traceId,
			),
		).toBe(W3C_TRACE_ID)
	})

	it('leaves the key out when there is no trace anywhere', () => {
		vi.stubEnv(AMZN_TRACE_ID_ENV, undefined)

		const context = runWithContext(
			{
				traceId: undefined,
			},
			() => getCurrentContext(),
		)

		expect(context).not.toHaveProperty('traceId')
	})
})
