
import { useEffect, useState } from 'react'
import {
    CalendarClock,
    CheckCircle2,
    Clock3,
    Archive,
    RefreshCw
} from 'lucide-react'
import { DateTime } from 'luxon'
import './RecurrenceIndicator.css'

const TIMEZONE = 'America/Los_Angeles'

export default function RecurrenceIndicator({ task }) {
    const [now, setNow] = useState(() => Date.now())

    const isCompleted = task.status === 'completed'
    const isArchived = task.active === false

    const isRecurring = ['daily', 'rolling'].includes(
        task.recurrence?.type
    )

    const nextMillis =
        task.nextAvailableAt?.toMillis?.() ?? null

    useEffect(() => {
        if (!isCompleted || !isRecurring || isArchived) {
            return
        }

        const interval = setInterval(() => {
            setNow(Date.now())
        }, 30000)

        return () => clearInterval(interval)
    }, [isCompleted, isRecurring, isArchived])

    if (isArchived) {
        return (
            <div className="recurrence-indicator archived">
                <Archive size={19} />

                <div>
                    <span>MISSION ARCHIVED</span>
                    <strong>Automatic resets paused</strong>
                </div>
            </div>
        )
    }

    if (!isCompleted) return null

    if (!isRecurring) {
        return (
            <div className="recurrence-indicator finished">
                <CheckCircle2 size={19} />

                <div>
                    <span>MISSION FINISHED</span>
                    <strong>No scheduled reset</strong>
                </div>
            </div>
        )
    }

    if (nextMillis === null) {
        return (
            <div className="recurrence-indicator pending">
                <Clock3 size={19} />

                <div>
                    <span>AWAITING SCHEDULE</span>
                    <strong>Next availability pending</strong>
                </div>
            </div>
        )
    }

    const next = DateTime.fromMillis(nextMillis, {
        zone: TIMEZONE
    })

    const current = DateTime.fromMillis(now, {
        zone: TIMEZONE
    })

    const isDue = nextMillis <= now

    let dayLabel

    if (next.hasSame(current, 'day')) {
        dayLabel = 'Today'
    } else if (
        next.hasSame(current.plus({ days: 1 }), 'day')
    ) {
        dayLabel = 'Tomorrow'
    } else {
        dayLabel = next.toFormat('ccc, MMM d, yyyy')
    }

    const timeLabel = next.toFormat('h:mm a')

    const scheduleLabel =
        task.recurrence.type === 'daily'
            ? 'Daily reset'
            : `Repeats every ${
                task.recurrence.repeatEveryHours
            } ${
                Number(task.recurrence.repeatEveryHours) === 1
                    ? 'hour'
                    : 'hours'
            }`

    return (
        <div
            className={`recurrence-indicator ${
                isDue ? 'due' : 'scheduled'
            }`}
        >
            {isDue
                ? <RefreshCw size={19} />
                : <CalendarClock size={19} />
            }

            <div>
                <span>
                    {isDue
                        ? 'RESET DUE'
                        : 'NEXT AVAILABLE'}
                </span>

                <strong>
                    {isDue
                        ? 'Awaiting automatic reopening'
                        : `${dayLabel} at ${timeLabel}`}
                </strong>

                <small>
                    {isDue
                        ? `Scheduled: ${dayLabel} at ${timeLabel} · Pacific Time`
                        : `${scheduleLabel} · Pacific Time`}
                </small>
            </div>
        </div>
    )
}
