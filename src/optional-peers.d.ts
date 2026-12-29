/**
 * The optional peers this package imports lazily but does not install as a
 * dev dependency, declared to the shape it uses. `@turystack/nestjs-audit`
 * depends on `@turystack/nestjs-events`, which reads this package: installing
 * it here would close a loop in the dev graph, so the bridge is typed by this
 * declaration and proved by `log-context.bridge.audit.test.ts`.
 */
declare module '@turystack/nestjs-audit' {
	export function registerAuditContext(
		reader: (() => object | undefined) | undefined,
	): void
}

declare module '@turystack/nestjs-cache' {
	export function registerTestContextReader(
		reader: (() => boolean) | undefined,
	): void
}
