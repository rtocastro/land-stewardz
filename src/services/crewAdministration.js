import { doc, runTransaction } from 'firebase/firestore'
import { auth, db } from '../firebase'

export async function updateCrewMember(member, changes, decision = null) {
  const uid = auth.currentUser?.uid
  if (!uid) throw new Error('Please sign in again.')
  const ref = doc(db, 'users', member.id)
  await runTransaction(db, async tx => {
    const actor = await tx.get(doc(db, 'users', uid))
    const snapshot = await tx.get(ref)
    if (!actor.exists() || actor.data().role !== 'executive' || actor.data().active !== true) throw new Error('Executive access required.')
    if (!snapshot.exists()) throw new Error('Crew profile no longer exists.')
    const current = snapshot.data()
    if (['displayName','role','active'].some(k => current[k] !== member[k]) || (current.pendingApproval === true) !== (member.pendingApproval === true)) throw new Error('Profile changed. Close and reopen before trying again.')
    if (decision) {
      if (!['approve','decline'].includes(decision) || current.pendingApproval !== true || current.active !== false || current.role !== 'volunteer' || uid === member.id) throw new Error('This application cannot be processed.')
      tx.update(ref, { active: decision === 'approve', pendingApproval: false })
      return
    }
    if (current.pendingApproval === true) throw new Error('Review the application first.')
    const { displayName, role, active } = changes
    const name = displayName.trim()
    if (!name || name.length > 100 || !['executive','board','volunteer'].includes(role) || typeof active !== 'boolean') throw new Error('Invalid crew details.')
    if (uid === member.id && (role !== current.role || active !== current.active)) throw new Error('You cannot change your own permissions.')
    tx.update(ref, { displayName: name, role, active })
  })
}
