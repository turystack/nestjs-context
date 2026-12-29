import { describe, expect, expectTypeOf, it } from 'vitest'
import type { z } from 'zod'

import type { RequestContext } from '@/context.types.js'
import {
	admitWorkspace,
	type ExternalReader,
	externalReaderSchema,
	openReaderFromContext,
	type READER_KINDS,
	type Reader,
	type ReaderOf,
	readerFromContext,
	readerSchema,
	systemReader,
} from '@/reader.js'

const request = (patch: Partial<RequestContext> = {}): RequestContext => ({
	correlationId: 'c1',
	ipAddress: '203.0.113.7',
	userAgent: 'vitest',
	...patch,
})

describe('admitWorkspace', () => {
	it('reads on in the organization mode with the new workspace among the linked ones', () => {
		expect(
			admitWorkspace(
				{
					kind: 'team',
					organization_id: 'org_1',
					workspace_id: 'wks_1',
				},
				'wks_9',
			),
		).toEqual({
			kind: 'team',
			organization_id: 'org_1',
			workspace_ids: [
				'wks_1',
				'wks_9',
			],
		})
		expect(
			admitWorkspace(
				{
					kind: 'team',
					organization_id: 'org_1',
					workspace_ids: [
						'wks_1',
					],
				},
				'wks_9',
			),
		).toEqual({
			kind: 'team',
			organization_id: 'org_1',
			workspace_ids: [
				'wks_1',
				'wks_9',
			],
		})
	})

	it('leaves an unbounded team reader and any other kind as they are', () => {
		expect(
			admitWorkspace(
				{
					kind: 'team',
					organization_id: 'org_1',
				},
				'wks_9',
			),
		).toEqual({
			kind: 'team',
			organization_id: 'org_1',
		})
		expect(
			admitWorkspace(
				{
					kind: 'system',
				},
				'wks_9',
			),
		).toEqual({
			kind: 'system',
		})
	})
})

describe('readerFromContext', () => {
	it('confines a team session to the workspace it acts in', () => {
		expect(
			readerFromContext(
				request({
					actor: {
						id: 'usr_1',
						organizationId: 'org_1',
						workspaceId: 'wks_1',
						workspaceIds: [
							'wks_1',
							'wks_2',
						],
					},
				}),
				'team',
			),
		).toEqual({
			kind: 'team',
			organization_id: 'org_1',
			workspace_id: 'wks_1',
		})
	})

	it('bounds a session of the whole organization by the workspaces the person holds a link in', () => {
		expect(
			readerFromContext(
				request({
					actor: {
						id: 'usr_1',
						organizationId: 'org_1',
						workspaceIds: [
							'wks_1',
							'wks_2',
						],
					},
				}),
				'team',
			),
		).toEqual({
			kind: 'team',
			organization_id: 'org_1',
			workspace_ids: [
				'wks_1',
				'wks_2',
			],
		})
	})

	it('accepts a confined team reader from outside, and refuses an empty workspace', () => {
		expect(
			externalReaderSchema.parse({
				kind: 'team',
				organization_id: 'org_1',
				workspace_id: 'wks_1',
			}),
		).toEqual({
			kind: 'team',
			organization_id: 'org_1',
			workspace_id: 'wks_1',
		})
		expect(() =>
			readerSchema.parse({
				kind: 'team',
				organization_id: 'org_1',
				workspace_id: '',
			}),
		).toThrow()
	})

	it('reads a team session as its organization', () => {
		expect(
			readerFromContext(
				request({
					actor: {
						id: 'usr_1',
						organizationId: 'org_1',
					},
				}),
				'team',
			),
		).toEqual({
			kind: 'team',
			organization_id: 'org_1',
		})
	})

	it('reads a person session as its own id', () => {
		expect(
			readerFromContext(
				request({
					actor: {
						id: 'usr_1',
						organizationId: 'org_1',
					},
				}),
				'person',
			),
		).toEqual({
			kind: 'person',
			user_id: 'usr_1',
		})
	})

	it("reads an operator's session as the operator", () => {
		expect(
			readerFromContext(
				request({
					actor: {
						id: 'usr_op',
						kind: 'operator',
					},
				}),
				'operator',
			),
		).toEqual({
			kind: 'operator',
		})
	})

	it('reads the public audience as public, signed in or not', () => {
		expect(readerFromContext(request(), 'public')).toEqual({
			kind: 'public',
		})
		expect(
			readerFromContext(
				request({
					actor: {
						id: 'usr_1',
						kind: 'operator',
						organizationId: 'org_1',
					},
				}),
				'public',
			),
		).toEqual({
			kind: 'public',
		})
		expect(readerFromContext(undefined, 'public')).toEqual({
			kind: 'public',
		})
	})

	it('never makes up the system: no actor on a non-public audience throws, request or not', () => {
		for (const audience of [
			'team',
			'person',
			'operator',
		] as const) {
			for (const context of [
				undefined,
				{
					correlationId: 'c1',
				},
				request(),
				{
					correlationId: 'c1',
					userAgent: 'curl',
				},
			]) {
				expect(() => readerFromContext(context, audience)).toThrow(
					`the "${audience}" audience has no actor`,
				)
			}
		}
	})

	it('refuses a team session without an organization', () => {
		expect(() =>
			readerFromContext(
				request({
					actor: {
						id: 'usr_1',
					},
				}),
				'team',
			),
		).toThrow('the "team" audience needs the organization')
	})

	it('refuses operator for a session that is not one', () => {
		for (const kind of [
			undefined,
			'user',
		] as const) {
			expect(() =>
				readerFromContext(
					request({
						actor: {
							id: 'usr_1',
							kind,
							organizationId: 'org_1',
						},
					}),
					'operator',
				),
			).toThrow('is not an operator')
		}
	})

	it('refuses an audience outside the type', () => {
		expect(() =>
			readerFromContext(
				request({
					actor: {
						id: 'usr_1',
					},
				}),
				'system' as never,
			),
		).toThrow('unknown audience "system"')
	})
})

describe('openReaderFromContext', () => {
	const profile = {
		user_id: 'usr_1',
	}

	it('reads as the person when there is a profile', () => {
		expect(
			openReaderFromContext(
				request({
					actor: {
						id: 'usr_1',
					},
				}),
				profile,
			),
		).toEqual({
			kind: 'person',
			user_id: 'usr_1',
		})
	})

	it.each([
		undefined,
		null,
	])('reads as anyone when the profile is %s', (missing) => {
		expect(openReaderFromContext(request(), missing)).toEqual({
			kind: 'public',
		})
		expect(openReaderFromContext(undefined, missing)).toEqual({
			kind: 'public',
		})
	})

	it('never takes a signed-in request without its actor for a visit', () => {
		expect(() => openReaderFromContext(request(), profile)).toThrow(
			'the "person" audience has no actor',
		)
	})

	it('types the reader as one of the two', () => {
		expectTypeOf(openReaderFromContext).returns.toEqualTypeOf<
			ReaderOf<'person' | 'public'>
		>()
	})
})

describe('systemReader', () => {
	it('is the system, said out loud', () => {
		expect(systemReader()).toEqual({
			kind: 'system',
		})
	})
})

describe('externalReaderSchema', () => {
	it('parses team, person and public', () => {
		for (const reader of [
			{
				kind: 'team',
				organization_id: 'org_1',
			},
			{
				kind: 'person',
				user_id: 'usr_1',
			},
			{
				kind: 'public',
			},
		]) {
			expect(externalReaderSchema.parse(reader)).toEqual(reader)
		}
	})

	it('never lets system or operator in from outside', () => {
		for (const kind of [
			'system',
			'operator',
		]) {
			expect(
				externalReaderSchema.safeParse({
					kind,
				}).success,
			).toBe(false)
		}
	})

	it('types what it parses as an external reader', () => {
		expectTypeOf<
			z.infer<typeof externalReaderSchema>
		>().toEqualTypeOf<ExternalReader>()
	})
})

describe('readerSchema', () => {
	it('parses every kind', () => {
		const readers: Reader[] = [
			{
				kind: 'operator',
			},
			{
				kind: 'system',
			},
			{
				kind: 'team',
				organization_id: 'org_1',
			},
			{
				kind: 'person',
				user_id: 'usr_1',
			},
			{
				kind: 'public',
			},
		]

		for (const reader of readers) {
			expect(readerSchema.parse(reader)).toEqual(reader)
		}
	})

	it('refuses a kind without its id, an empty id, an unknown kind and a stray key', () => {
		for (const value of [
			{
				kind: 'team',
			},
			{
				kind: 'team',
				organization_id: '',
			},
			{
				kind: 'person',
			},
			{
				kind: 'user',
			},
			{
				kind: 'system',
				organization_id: 'org_1',
			},
		]) {
			expect(readerSchema.safeParse(value).success).toBe(false)
		}
	})

	it('narrows the reader to the audience asked for', () => {
		const _check = (context: RequestContext) => {
			expectTypeOf(readerFromContext(context, 'team')).toEqualTypeOf<
				ReaderOf<'team'>
			>()
			expectTypeOf(readerFromContext(context, 'person')).toEqualTypeOf<
				ReaderOf<'person'>
			>()
			expectTypeOf(readerFromContext(context, 'public')).toEqualTypeOf<
				ReaderOf<'public'>
			>()
			expectTypeOf(readerFromContext(context, 'operator')).toEqualTypeOf<
				ReaderOf<'operator'>
			>()
			expectTypeOf(systemReader()).toEqualTypeOf<ReaderOf<'system'>>()

			// A table that declares team and person only takes those.
			const takesTeamOrPerson = (_reader: ReaderOf<'team' | 'person'>) =>
				undefined

			takesTeamOrPerson(readerFromContext(context, 'team'))
			// @ts-expect-error — public is not one of them
			takesTeamOrPerson(readerFromContext(context, 'public'))
		}

		expect(_check).toBeTypeOf('function')
	})

	it('matches the type and the kinds list', () => {
		expectTypeOf<z.infer<typeof readerSchema>>().toEqualTypeOf<Reader>()
		expectTypeOf<(typeof READER_KINDS)[number]>().toEqualTypeOf<
			Reader['kind']
		>()
		expectTypeOf<ReaderOf<'team'>>().toEqualTypeOf<{
			kind: 'team'
			organization_id: string
			workspace_id?: string
			workspace_ids?: readonly string[]
		}>()
	})
})
