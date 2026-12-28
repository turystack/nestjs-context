import {
	AMZN_TRACE_ID_ENV,
	AMZN_TRACE_ID_HEADER,
	TRACEPARENT_HEADER,
} from '@/context.constants.js'

/** Incoming headers as Node exposes them: lowercase names, repeats as arrays. */
export type TraceHeaders = Record<string, string | string[] | undefined>

/**
 * `version-traceid-parentid-flags`, anchored at both ends. `ff` is a reserved,
 * invalid version. Version `00` ends at the flags; a later version may append
 * fields, each after a `-`, and nothing else.
 */
const TRACEPARENT =
	/^(?!ff)([0-9a-f]{2})-([0-9a-f]{32})-([0-9a-f]{16})-[0-9a-f]{2}(-[0-9a-f-]*)?$/

/** An all-zero trace or parent id means "no trace" in W3C Trace Context. */
const ALL_ZEROS = /^0+$/

/** An X-Ray trace id: `1-` + 8 hex digits of epoch seconds + 24 hex digits. */
const XRAY_ROOT = /^1-[0-9a-f]{8}-[0-9a-f]{24}$/

const first = (value: string | string[] | undefined): string | undefined => {
	const isRepeated = Array.isArray(value)

	return isRepeated ? value[0] : value
}

/** Returns the trace id of a W3C `traceparent` value, when well formed. */
export function traceIdFromTraceparent(
	value: string | undefined,
): string | undefined {
	const match = value?.trim().toLowerCase().match(TRACEPARENT)

	if (!match) {
		return undefined
	}

	const [, version, traceId, parentId, extra] = match

	if (version === '00' && extra !== undefined) {
		return undefined
	}

	const isEmptyTraceId = ALL_ZEROS.test(traceId)

	if (isEmptyTraceId) {
		return undefined
	}

	const isEmptyParentId = ALL_ZEROS.test(parentId)

	return isEmptyParentId ? undefined : traceId
}

/**
 * Returns the `Root` of an X-Ray `Root=1-…;Parent=…;Sampled=…` value, when it
 * is a well-formed trace id. The header comes from outside: anything else —
 * markup, an 8000-character value — is dropped rather than logged.
 */
export function traceIdFromAmznTraceId(
	value: string | undefined,
): string | undefined {
	for (const part of value?.split(';') ?? []) {
		const separator = part.indexOf('=')
		const key = part.slice(0, separator).trim()
		const root = part.slice(separator + 1).trim()

		if (separator === -1) {
			continue
		}

		const isRootKey = key.toLowerCase() === 'root'

		if (isRootKey) {
			const isTraceId = XRAY_ROOT.test(root)

			return isTraceId ? root : undefined
		}
	}

	return undefined
}

/**
 * Reads the trace id of an incoming request: W3C `traceparent` first, the
 * X-Ray `x-amzn-trace-id` otherwise. `undefined` when neither is usable.
 */
export function traceIdFromHeaders(headers: TraceHeaders): string | undefined {
	return (
		traceIdFromTraceparent(first(headers[TRACEPARENT_HEADER])) ??
		traceIdFromAmznTraceId(first(headers[AMZN_TRACE_ID_HEADER]))
	)
}

/**
 * Reads the trace id the Lambda runtime exposes for the invocation in flight.
 * The fallback for entrypoints with no headers — an event handler, a tick.
 */
export function traceIdFromEnvironment(
	environment: NodeJS.ProcessEnv = process.env,
): string | undefined {
	return traceIdFromAmznTraceId(environment[AMZN_TRACE_ID_ENV])
}
