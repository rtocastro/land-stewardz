
import { getNextAvailableAt } from './taskRecurrence.js'

const timezone = 'America/Los_Angeles'

const tests = [
  {
    name: 'Daily reset — next morning',
    recurrence: {
      type: 'daily',
      resetTime: '07:00',
      timezone
    },
    completed: '2026-11-27T10:00:00-08:00',
    expected: '2026-11-28T15:00:00.000Z'
  },
  {
    name: 'Daily reset — same morning',
    recurrence: {
      type: 'daily',
      resetTime: '07:00',
      timezone
    },
    completed: '2026-11-27T06:00:00-08:00',
    expected: '2026-11-27T15:00:00.000Z'
  },
  {
    name: 'Rolling interval — 48 hours',
    recurrence: {
      type: 'rolling',
      repeatEveryHours: 48,
      timezone
    },
    completed: '2026-11-27T10:00:00-08:00',
    expected: '2026-11-29T18:00:00.000Z'
  },
  {
    name: 'One-time mission',
    recurrence: {
      type: 'none'
    },
    completed: '2026-11-27T10:00:00-08:00',
    expected: null
  },
  {
    name: 'Daylight saving time transition',
    recurrence: {
      type: 'daily',
      resetTime: '07:00',
      timezone
    },
    completed: '2026-03-07T10:00:00-08:00',
    expected: '2026-03-08T14:00:00.000Z'
  }
]

let failures = 0

for (const test of tests) {
  const result = getNextAvailableAt(
    test.recurrence,
    new Date(test.completed)
  )

  const actual = result?.toISOString() ?? null
  const passed = actual === test.expected

  if (!passed) failures++

  console.log(
    `${passed ? 'PASS' : 'FAIL'} — ${test.name}`
  )

  if (!passed) {
    console.log('Expected:', test.expected)
    console.log('Actual:', actual)
  }
}

if (failures > 0) {
  process.exitCode = 1
}
