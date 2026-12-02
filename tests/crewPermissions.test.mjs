
import {
    initializeTestEnvironment,
    assertSucceeds,
    assertFails
} from '@firebase/rules-unit-testing'

import {
    doc,
    getDoc,
    setDoc,
    updateDoc,
    deleteDoc
} from 'firebase/firestore'

import { readFileSync } from 'node:fs'
import { test, before, beforeEach, after } from 'node:test'

let env

before(async () => {
    env = await initializeTestEnvironment({
        projectId: 'demo-land-stewardz',
        firestore: {
            host: '127.0.0.1',
            port: 8080,
            rules: readFileSync('firestore.rules', 'utf8')
        }
    })
})

beforeEach(async () => {
    await env.clearFirestore()

    await env.withSecurityRulesDisabled(async context => {
        const db = context.firestore()

        const profiles = {
            executive1: {
                displayName: 'Executive One',
                role: 'executive',
                active: true
            },
            executive2: {
                displayName: 'Executive Two',
                role: 'executive',
                active: true
            },
            board1: {
                displayName: 'Board Member',
                role: 'board',
                active: true
            },
            volunteer1: {
                displayName: 'Test Volunteer',
                role: 'volunteer',
                active: true
            },
            inactive1: {
                displayName: 'Inactive Executive',
                role: 'executive',
                active: false
            }
        }

        for (const [uid, profile] of Object.entries(profiles)) {
            await setDoc(doc(db, 'users', uid), profile)
        }
    })
})

after(async () => {
    if (env) await env.cleanup()
})

function profile(actor, target) {
    const db = env.authenticatedContext(actor).firestore()
    return doc(db, 'users', target)
}

test('01 - Executive can edit a volunteer name', async () => {
    await assertSucceeds(
        updateDoc(profile('executive1', 'volunteer1'), {
            displayName: 'Updated Volunteer'
        })
    )
})

test('02 - Executive can change another member role', async () => {
    await assertSucceeds(
        updateDoc(profile('executive1', 'volunteer1'), {
            role: 'board'
        })
    )
})

test('03 - Executive can deactivate another member', async () => {
    await assertSucceeds(
        updateDoc(profile('executive1', 'volunteer1'), {
            active: false
        })
    )
})

test('04 - Executive can reactivate another member', async () => {
    await assertSucceeds(
        updateDoc(profile('executive1', 'inactive1'), {
            active: true
        })
    )
})

test('05 - Executive cannot deactivate themselves', async () => {
    await assertFails(
        updateDoc(profile('executive1', 'executive1'), {
            active: false
        })
    )
})

test('06 - Executive cannot demote themselves', async () => {
    await assertFails(
        updateDoc(profile('executive1', 'executive1'), {
            role: 'volunteer'
        })
    )
})

test('07 - Executive can edit their own name', async () => {
    await assertSucceeds(
        updateDoc(profile('executive1', 'executive1'), {
            displayName: 'Updated Executive'
        })
    )
})

test('08 - Executive cannot delete a crew profile', async () => {
    await assertFails(
        deleteDoc(profile('executive1', 'volunteer1'))
    )
})

test('09 - Board cannot change crew roles', async () => {
    await assertFails(
        updateDoc(profile('board1', 'volunteer1'), {
            role: 'executive'
        })
    )
})

test('10 - Volunteer cannot promote themselves', async () => {
    await assertFails(
        updateDoc(profile('volunteer1', 'volunteer1'), {
            role: 'executive'
        })
    )
})

test('11 - Inactive executive cannot administer crew', async () => {
    await assertFails(
        updateDoc(profile('inactive1', 'volunteer1'), {
            role: 'board'
        })
    )
})

test('12 - Invalid role is rejected', async () => {
    await assertFails(
        updateDoc(profile('executive1', 'volunteer1'), {
            role: 'superadmin'
        })
    )
})

test('13 - Invalid active status is rejected', async () => {
    await assertFails(
        updateDoc(profile('executive1', 'volunteer1'), {
            active: 'yes'
        })
    )
})

test('14 - Unauthorized profile fields are rejected', async () => {
    await assertFails(
        updateDoc(profile('executive1', 'volunteer1'), {
            permissions: 'all'
        })
    )
})

test('15 - Volunteer can read their own profile', async () => {
    await assertSucceeds(
        getDoc(profile('volunteer1', 'volunteer1'))
    )
})

test('16 - Volunteer cannot read another profile', async () => {
    await assertFails(
        getDoc(profile('volunteer1', 'executive1'))
    )
})

test('17 - Board can read crew profiles', async () => {
    await assertSucceeds(
        getDoc(profile('board1', 'volunteer1'))
    )
})

test('18 - Executive can create a valid crew profile', async () => {
    await assertSucceeds(
        setDoc(profile('executive1', 'newVolunteer'), {
            displayName: 'New Volunteer',
            role: 'volunteer',
            active: true
        })
    )
})

test('19 - Volunteer cannot create crew profiles', async () => {
    await assertFails(
        setDoc(profile('volunteer1', 'newVolunteer'), {
            displayName: 'New Volunteer',
            role: 'volunteer',
            active: true
        })
    )
})

test('20 - Deactivated volunteer loses mission access', async () => {
    await assertSucceeds(
        updateDoc(profile('executive1', 'volunteer1'), {
            active: false
        })
    )

    const db = env.authenticatedContext('volunteer1').firestore()

    await assertFails(
        getDoc(doc(db, 'tasks', 'testMission'))
    )

    await assertSucceeds(
        getDoc(profile('volunteer1', 'volunteer1'))
    )
})
