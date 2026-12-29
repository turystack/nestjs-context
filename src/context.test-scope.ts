import { AsyncLocalStorage } from 'node:async_hooks'

/** What the operation in flight carries when it belongs to a test. */
export type TestScope = {
	/** The run it belongs to; absent when only the mark crossed (a table's row). */
	runId?: string
}

/**
 * Its own storage, not a field of the request's context: a scope opened inside
 * a test — a record, a nested `run()` — never loses the mark, and a mark
 * opened inside a request ends where its callback ends.
 */
const testScopeStorage = new AsyncLocalStorage<TestScope>()

/**
 * Runs `work` as part of a test, down to every awaited call. What reads it:
 * `@turystack/nestjs-database`, which writes test rows inside it and does not
 * see them outside, and `@turystack/nestjs-events`, which carries it to the
 * worker.
 *
 * Whoever opens it has already proven the test: `@turystack/nestjs-testing`
 * checks the key and the run of a request first. Nothing inside a test leaves
 * it, and an inner scope without a run keeps the outer one's.
 *
 * @example
 * ```ts
 * await runInTest({ runId }, () => createOrganization.execute(input))
 * ```
 */
export function runInTest<T>(scope: TestScope, work: () => T): T {
	const runId = scope.runId ?? testScopeStorage.getStore()?.runId

	return testScopeStorage.run(
		runId === undefined
			? {}
			: {
					runId,
				},
		work,
	)
}

/** The test the operation in flight belongs to, or `undefined` outside one. */
export function currentTest(): TestScope | undefined {
	return testScopeStorage.getStore()
}

/** Whether the operation in flight belongs to a test. */
export function isInTest(): boolean {
	return testScopeStorage.getStore() !== undefined
}
