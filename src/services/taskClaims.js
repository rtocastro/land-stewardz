
import {
  collection,
  doc,
  runTransaction,
  serverTimestamp
} from 'firebase/firestore'
import { auth, db } from '../firebase'

async function updateMission(taskId, action) {
  const user = auth.currentUser

  if (!user) {
    throw new Error('Please sign in first.')
  }

  const taskRef = doc(db, 'tasks', taskId)
  const activityRef = doc(collection(db, 'activity'))

  await runTransaction(db, async transaction => {
    const snapshot = await transaction.get(taskRef)

    if (!snapshot.exists()) {
      throw new Error('This mission no longer exists.')
    }

    const task = snapshot.data()

    if (task.active !== true) {
      throw new Error('This mission is no longer active.')
    }

    let updates = {}

    switch (action) {
      case 'claimed':
        if (
          task.status !== 'available' ||
          task.assignedTo !== null
        ) {
          throw new Error(
            'Someone has already claimed this mission.'
          )
        }

        updates = {
          status: 'in-progress',
          assignedTo: user.uid,
          claimedAt: serverTimestamp()
        }
        break

      case 'completed':
        if (
          task.status !== 'in-progress' ||
          task.assignedTo !== user.uid
        ) {
          throw new Error(
            'You cannot complete a mission that is not assigned to you.'
          )
        }

        updates = {
          status: 'completed',
          completedBy: user.uid,
          completedAt: serverTimestamp()
        }
        break

      case 'released':
        if (
          task.status !== 'in-progress' ||
          task.assignedTo !== user.uid
        ) {
          throw new Error(
            'You cannot release a mission that is not assigned to you.'
          )
        }

        updates = {
          status: 'available',
          assignedTo: null,
          claimedAt: null
        }
        break

      default:
        throw new Error('Unrecognized mission action.')
    }

    transaction.update(taskRef, {
      ...updates,
      lastActivityId: activityRef.id,
      updatedAt: serverTimestamp()
    })

    transaction.set(activityRef, {
      taskId,
      taskTitle: task.title,
      category: task.category || 'Other',
      action,
      userId: user.uid,
      previousStatus: task.status,
      newStatus: updates.status,
      claimedAt: action === 'claimed'
        ? serverTimestamp()
        : task.claimedAt ?? null,
      createdAt: serverTimestamp()
    })
  })
}

export async function claimTask(taskId) {
  return updateMission(taskId, 'claimed')
}

export async function completeTask(taskId) {
  return updateMission(taskId, 'completed')
}

export async function releaseTask(taskId) {
  return updateMission(taskId, 'released')
}
