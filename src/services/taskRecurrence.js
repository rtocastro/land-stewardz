
import { DateTime } from 'luxon'

const DEFAULT_TIMEZONE = 'America/Los_Angeles'

export function getNextAvailableAt(
  recurrence,
  completedAt = new Date()
) {
  if (!recurrence || recurrence.type === 'none') {
    return null
  }

  const timezone =
    recurrence.timezone || DEFAULT_TIMEZONE

  const completionDate =
    typeof completedAt?.toDate === 'function'
      ? completedAt.toDate()
      : completedAt

  const completed = DateTime.fromJSDate(
    completionDate,
    { zone: timezone }
  )

  if (!completed.isValid) {
    throw new Error('Invalid completion date or timezone.')
  }

  // Rolling interval
  if (recurrence.type === 'rolling') {
    const hours = Number(recurrence.repeatEveryHours)

    if (!Number.isSafeInteger(hours) || hours < 1) {
      throw new Error('Invalid recurrence interval.')
    }

    const next = completed.plus({ hours })

    if (!next.isValid) {
      throw new Error('Invalid next availability date.')
    }

    return next.toJSDate()
  }

  // Daily fixed reset
  if (recurrence.type === 'daily') {
    const resetTime = recurrence.resetTime || '07:00'

    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(resetTime)) {
      throw new Error('Invalid daily reset time.')
    }

    const [hour, minute] = resetTime
      .split(':')
      .map(Number)

    let next = completed.set({
      hour,
      minute,
      second: 0,
      millisecond: 0
    })

    if (next.toMillis() <= completed.toMillis()) {
      next = completed.plus({ days: 1 }).set({
        hour,
        minute,
        second: 0,
        millisecond: 0
      })
    }

    return next.toJSDate()
  }

  throw new Error('Unrecognized recurrence type.')
}
