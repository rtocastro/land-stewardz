
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { getNextAvailableAt } from './taskRecurrence.js'

const timezone = 'America/Los_Angeles'

const daily = (resetTime = '07:00') => ({
    type: 'daily',
    resetTime,
    timezone
})

const rolling = hours => ({
    type: 'rolling',
    repeatEveryHours: hours,
    timezone
})

const cases = [
    {
        name: 'Daily reset — next morning',
        recurrence: daily(),
        completed: '2026-11-27T10:00:00-08:00',
        expected: '2026-11-28T15:00:00.000Z'
    },
    {
        name: 'Daily reset — same morning',
        recurrence: daily(),
        completed: '2026-11-27T06:00:00-08:00',
        expected: '2026-11-27T15:00:00.000Z'
    },
    {
        name: 'Rolling interval — 48 hours',
        recurrence: rolling(48),
        completed: '2026-11-27T10:00:00-08:00',
        expected: '2026-11-29T18:00:00.000Z'
    },
    {
        name: 'One-time mission',
        recurrence: { type: 'none' },
        completed: '2026-11-27T10:00:00-08:00',
        expected: null
    },
    {
        name: 'Spring daylight-saving transition',
        recurrence: daily(),
        completed: '2026-03-07T10:00:00-08:00',
        expected: '2026-03-08T14:00:00.000Z'
    },
    {
        name: 'Autumn daylight-saving transition',
        recurrence: daily(),
        completed: '2026-10-31T10:00:00-07:00',
        expected: '2026-11-01T15:00:00.000Z'
    },
    {
        name: 'Spring daily reset — 23 elapsed hours',
        recurrence: daily(),
        completed: '2026-03-07T07:00:00-08:00',
        expected: '2026-03-08T14:00:00.000Z'
    },
    {
        name: 'Autumn daily reset — 25 elapsed hours',
        recurrence: daily(),
        completed: '2026-10-31T07:00:00-07:00',
        expected: '2026-11-01T15:00:00.000Z'
    },
    {
        name: 'Spring rolling reset — exactly 24 hours',
        recurrence: rolling(24),
        completed: '2026-03-07T07:00:00-08:00',
        expected: '2026-03-08T15:00:00.000Z'
    },
    {
        name: 'Autumn rolling reset — exactly 24 hours',
        recurrence: rolling(24),
        completed: '2026-10-31T07:00:00-07:00',
        expected: '2026-11-01T14:00:00.000Z'
    },
    {
        name: 'Completion exactly at daily reset',
        recurrence: daily(),
        completed: '2026-11-27T07:00:00-08:00',
        expected: '2026-11-28T15:00:00.000Z'
    },
    {
        name: 'Completion one millisecond before reset',
        recurrence: daily(),
        completed: '2026-11-27T06:59:59.999-08:00',
        expected: '2026-11-27T15:00:00.000Z'
    },
    {
        name: 'Earliest supported daily reset',
        recurrence: daily('03:00'),
        completed: '2026-03-07T10:00:00-08:00',
        expected: '2026-03-08T10:00:00.000Z'
    },
    {
        name: 'Latest supported daily reset',
        recurrence: daily('23:59'),
        completed: '2026-11-27T10:00:00-08:00',
        expected: '2026-11-28T07:59:00.000Z'
    },
    {
        name: 'Minimum rolling interval',
        recurrence: rolling(1),
        completed: '2026-11-27T10:00:00-08:00',
        expected: '2026-11-27T19:00:00.000Z'
    },
    {
        name: 'Maximum supported rolling interval',
        recurrence: rolling(8760),
        completed: '2026-11-27T10:00:00-08:00',
        expected: '2027-11-27T18:00:00.000Z'
    },
    {
        name: 'Missing recurrence configuration',
        recurrence: null,
        completed: '2026-11-27T10:00:00-08:00',
        expected: null
    }
]

for (const entry of cases) {
    test(entry.name, () => {
        const result = getNextAvailableAt(
            entry.recurrence,
            new Date(entry.completed)
        )

        assert.equal(
            result?.toISOString() ?? null,
            entry.expected
        )
    })
}

test('Reject zero-hour rolling interval', () => {
    assert.throws(
        () => getNextAvailableAt(rolling(0)),
        /Invalid recurrence interval/
    )
})

test('Reject fractional rolling interval', () => {
    assert.throws(
        () => getNextAvailableAt(rolling(1.5)),
        /Invalid recurrence interval/
    )
})

test('Reject malformed daily reset time', () => {
    assert.throws(
        () => getNextAvailableAt(daily('25:00')),
        /Invalid daily reset time/
    )
})
