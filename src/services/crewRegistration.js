
import {
    doc,
    runTransaction
} from 'firebase/firestore'

import { auth, db } from '../firebase'

export async function createPendingCrewProfile(uid, displayName) {
    const name = displayName.trim()

    if (!auth.currentUser || auth.currentUser.uid !== uid) {
        throw new Error(
            'Please sign in before completing registration.'
        )
    }

    if (!name || name.length > 100) {
        throw new Error(
            'Enter a name between 1 and 100 characters.'
        )
    }

    const profileRef = doc(db, 'users', uid)

    await runTransaction(db, async transaction => {
        const snapshot = await transaction.get(profileRef)

        // Never overwrite an existing crew profile.
        if (snapshot.exists()) {
            return
        }

        transaction.set(profileRef, {
            displayName: name,
            role: 'volunteer',
            active: false,
            pendingApproval: true
        })
    })
}
