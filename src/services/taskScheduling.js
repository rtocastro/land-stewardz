
import {
    doc,
    runTransaction,
    serverTimestamp,
    Timestamp,
    deleteField
} from 'firebase/firestore'

import { db } from '../firebase'
import { getNextAvailableAt } from './taskRecurrence'

function isSchedulableMission(task) {
    return (
        task.active === true &&
        task.status === 'completed' &&
        Boolean(task.completedAt) &&
        ['daily', 'rolling'].includes(task.recurrence?.type)
    )
}

export async function scheduleCompletedTask(taskId) {
    const taskRef = doc(db, 'tasks', taskId)

    return runTransaction(db, async transaction => {
        const snapshot = await transaction.get(taskRef)

        if (!snapshot.exists()) return false

        const task = snapshot.data()

        if (!isSchedulableMission(task)) {
            return false
        }

        const nextAvailableAt = getExpectedTimestamp(task)

        if (!nextAvailableAt) {
            return false
        }

        if (
            typeof task.nextAvailableAt?.isEqual === 'function' &&
            task.nextAvailableAt.isEqual(nextAvailableAt)
        ) {
            return false
        }

        transaction.update(taskRef, {
            nextAvailableAt,
            updatedAt: serverTimestamp()
        })

        return true
    })
}

export async function resetRecurringTask(taskId) {
    const taskRef = doc(db, 'tasks', taskId)

    return runTransaction(db, async transaction => {
        const snapshot = await transaction.get(taskRef)

        if (!snapshot.exists()) return false

        const task = snapshot.data()

        if (!isSchedulableMission(task)) {
            return false
        }

        if (
            typeof task.nextAvailableAt?.toMillis !== 'function'
        ) {
            return false
        }

        const expected = getExpectedTimestamp(task)

        if (
            !expected ||
            !expected.isEqual(task.nextAvailableAt)
        ) {
            return false
        }

        if (
            task.nextAvailableAt.toMillis() > Date.now()
        ) {
            return false
        }

        transaction.update(taskRef, {
            status: 'available',
            assignedTo: null,
            claimedAt: null,
            completedAt: null,
            completedBy: null,
            nextAvailableAt: deleteField(),
            updatedAt: serverTimestamp()
        })

        return true
    })
}

function getExpectedTimestamp(task) {
    if (!isSchedulableMission(task)) {
        return null
    }

    if (task.recurrence.type === 'rolling') {
        const hours = Number(
            task.recurrence.repeatEveryHours
        )

        if (!Number.isSafeInteger(hours) || hours < 1) {
            throw new Error('Invalid recurrence interval.')
        }

        return new Timestamp(
            task.completedAt.seconds + hours * 3600,
            task.completedAt.nanoseconds
        )
    }

    const nextDate = getNextAvailableAt(
        task.recurrence,
        task.completedAt
    )

    return nextDate
        ? Timestamp.fromDate(nextDate)
        : null
}

export function needsScheduleUpdate(task) {
    if (!isSchedulableMission(task)) {
        return false
    }

    const expected = getExpectedTimestamp(task)

    if (!expected) {
        return false
    }

    if (
        typeof task.nextAvailableAt?.isEqual !== 'function'
    ) {
        return true
    }

    return !task.nextAvailableAt.isEqual(expected)
}

export function isRecurringTaskDue(
    task,
    now = Date.now()
) {
    if (!isSchedulableMission(task)) {
        return false
    }

    if (
        typeof task.nextAvailableAt?.toMillis !== 'function'
    ) {
        return false
    }

    const expected = getExpectedTimestamp(task)

    if (
        !expected ||
        !expected.isEqual(task.nextAvailableAt)
    ) {
        return false
    }

    return task.nextAvailableAt.toMillis() <= now
}
