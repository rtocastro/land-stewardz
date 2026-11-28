
import {
  doc,
  runTransaction,
  serverTimestamp,
  Timestamp,
  deleteField
} from 'firebase/firestore'

import { db } from '../firebase'
import { getNextAvailableAt } from './taskRecurrence'

export async function scheduleCompletedTask(taskId) {
  const taskRef = doc(db, 'tasks', taskId)

  return runTransaction(db, async transaction => {
    const snapshot = await transaction.get(taskRef)

    if (!snapshot.exists()) return false

    const task = snapshot.data()

    if (
      task.active !== true ||
      task.status !== 'completed' ||
      !task.completedAt
    ) {
      return false
    }

    const nextDate = getNextAvailableAt(
      task.recurrence,
      task.completedAt
    )

    const nextAvailableAt = nextDate
      ? Timestamp.fromDate(nextDate)
      : null

    if (
      task.nextAvailableAt === null &&
      nextAvailableAt === null
    ) {
      return false
    }

    if (
      task.nextAvailableAt &&
      nextAvailableAt &&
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

    // Never reset inactive or unfinished missions.
    if (
      task.active !== true ||
      task.status !== 'completed'
    ) {
      return false
    }

    // Only recurring missions qualify.
    if (
      !['daily', 'rolling'].includes(
        task.recurrence?.type
      )
    ) {
      return false
    }

    // Confirm that a reset timestamp exists.
    if (!task.nextAvailableAt?.toMillis) {
      return false
    }

    // Recalculate the expected schedule to avoid
    // resetting from an outdated recurrence setting.
    if (!task.completedAt) return false

    const expectedDate = getNextAvailableAt(
      task.recurrence,
      task.completedAt
    )

    if (
      !expectedDate ||
      expectedDate.getTime() !==
        task.nextAvailableAt.toMillis()
    ) {
      return false
    }

    // Check whether the reset is due.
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


export function needsScheduleUpdate(task) {
  if (
    task.active !== true ||
    task.status !== 'completed' ||
    !task.completedAt
  ) {
    return false
  }

  const expectedDate = getNextAvailableAt(
    task.recurrence,
    task.completedAt
  )

  if (!expectedDate) {
    return task.nextAvailableAt !== null
  }

  if (
    typeof task.nextAvailableAt?.toMillis !== 'function'
  ) {
    return true
  }

  return (
    task.nextAvailableAt.toMillis() !==
    expectedDate.getTime()
  )
}


export function isRecurringTaskDue(
  task,
  now = Date.now()
) {
  if (
    task.active !== true ||
    task.status !== 'completed' ||
    !task.completedAt
  ) {
    return false
  }

  if (
    !['daily', 'rolling'].includes(
      task.recurrence?.type
    )
  ) {
    return false
  }

  if (
    typeof task.nextAvailableAt?.toMillis !== 'function'
  ) {
    return false
  }

  if (needsScheduleUpdate(task)) {
    return false
  }

  return task.nextAvailableAt.toMillis() <= now
}

