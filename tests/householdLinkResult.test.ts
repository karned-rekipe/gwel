import assert from 'node:assert/strict'
import test from 'node:test'
import { householdLinkMatches } from '../src/components/settings/householdLinkResult.ts'
import type { HouseholdMember } from '../src/types/householdMember.ts'

const person = (uuid: string, membership_id: string | null): HouseholdMember => ({
  uuid, membership_id, version: 1, name: uuid, member_type: 'resident', gender: null, birth_year: null, avatar_data: null, color: '#000000',
})

test('confirms changes only when the freshly read profile matches the request', () => {
  const stale = [person('previous', 'account'), person('new', null)]
  const changed = [person('previous', null), person('new', 'account')]
  assert.equal(householdLinkMatches(stale, 'account', 'new'), false)
  assert.equal(householdLinkMatches(changed, 'account', 'new'), true)
  assert.equal(householdLinkMatches([person('a', 'account'), person('b', 'account')], 'account', 'a'), false)
  assert.equal(householdLinkMatches(stale, 'account', null), false)
  assert.equal(householdLinkMatches([person('new', null)], 'account', null), true)
})
