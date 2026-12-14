import assert from 'node:assert/strict'
import test from 'node:test'

import {
  isoFromZonedDateTimeLocal,
  zonedDateTimeLocalFromIso,
} from '../src/utils/zonedDateTime.ts'

test('round-trips a household local time independently from the browser timezone', () => {
  assert.equal(
    zonedDateTimeLocalFromIso('2027-01-14T19:00:00.000Z', 'Europe/Paris'),
    '2027-01-14T20:00',
  )
  assert.equal(
    isoFromZonedDateTimeLocal('2027-01-14T20:00', 'Europe/Paris'),
    '2027-01-14T19:00:00.000Z',
  )
})

test('rejects a local time that does not exist during the spring DST transition', () => {
  assert.equal(isoFromZonedDateTimeLocal('2027-03-28T02:30', 'Europe/Paris'), null)
})
