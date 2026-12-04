
import {
    initializeTestEnvironment,
    assertSucceeds,
    assertFails
} from '@firebase/rules-unit-testing'

import {
    doc,
    collection,
    getDoc,
    getDocs,
    setDoc,
    updateDoc,
    deleteDoc,
    serverTimestamp
} from 'firebase/firestore'

import { readFileSync } from 'node:fs'
import { test, before, beforeEach, after } from 'node:test'
import assert from 'node:assert/strict'

const PROJECT_ID = 'demo-land-stewardz-security'
const HOST = '127.0.0.1'
const PORT = 8081

let env

// ISOLATED SECURITY ENVIRONMENT

before(async () => {
    assert.equal(
        process.env.FIRESTORE_EMULATOR_HOST,
        `${HOST}:${PORT}`,
        'Safety check failed. Use the isolated security emulator.'
    )

    env = await initializeTestEnvironment({
        projectId: PROJECT_ID,
        firestore: {
            host: HOST,
            port: PORT,
            rules: readFileSync('firestore.rules', 'utf8')
        }
    })
})

// FRESH FIXTURES BEFORE EVERY TEST

beforeEach(async () => {
    await env.clearFirestore()

    await env.withSecurityRulesDisabled(async context => {
        const db = context.firestore()

        const profiles = {
            executive1: {
                displayName: 'Test Executive',
                role: 'executive',
                active: true,
                pendingApproval: false
            },

            board1: {
                displayName: 'Test Board Member',
                role: 'board',
                active: true,
                pendingApproval: false
            },

            volunteer1: {
                displayName: 'Test Volunteer',
                role: 'volunteer',
                active: true,
                pendingApproval: false
            },

            inactiveBoard: {
                displayName: 'Inactive Board Member',
                role: 'board',
                active: false,
                pendingApproval: false
            },

            inactiveVolunteer: {
                displayName: 'Inactive Volunteer',
                role: 'volunteer',
                active: false,
                pendingApproval: false
            },

            applicant1: {
                displayName: 'Pending Applicant',
                role: 'volunteer',
                active: false,
                pendingApproval: true
            }
        }

        for (const [uid, profile] of Object.entries(profiles)) {
            await setDoc(doc(db, 'users', uid), profile)
        }

        await setDoc(
            doc(db, 'tasks', 'testMission'),
            missionData()
        )

        await setDoc(
            doc(db, 'tasks', 'archivedMission'),
            missionData({
                title: 'Archived Mission',
                active: false
            })
        )

        await setDoc(
            doc(db, 'activity', 'testActivity'),
            {
                taskId: 'testMission',
                taskTitle: 'Security Test Mission',
                category: 'Gardening',
                action: 'released',
                userId: 'volunteer1',
                previousStatus: 'in-progress',
                newStatus: 'available',
                claimedAt: null,
                createdAt: serverTimestamp()
            }
        )
    })
})

after(async () => {
    if (env) await env.cleanup()
})

// HELPERS

function actorDb(actor) {
    return env.authenticatedContext(actor, { email_verified: true }).firestore()
}

function profile(actor, target) {
    return doc(actorDb(actor), 'users', target)
}

function mission(actor, target = 'testMission') {
    return doc(actorDb(actor), 'tasks', target)
}

function activity(actor, target = 'testActivity') {
    return doc(actorDb(actor), 'activity', target)
}

function missionData(overrides = {}) {
    return {
        title: 'Security Test Mission',
        category: 'Gardening',
        instructions: 'Testing board permissions.',
        difficulty: 'light',
        estimatedMinutes: 10,
        createdBy: 'board1',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        active: true,
        status: 'available',
        assignedTo: null,
        recurrence: {
            type: 'none', repeatEveryHours: null, resetTime: null, resetHour: null, resetMinute: null, timezone: 'America/Los_Angeles'
        },
        ...overrides
    }
}

// ========================================
// A — AUTHORIZED BOARD OPERATIONS
// ========================================

test('01 - Board can read crew profiles', async () => {
    const snapshot = await assertSucceeds(
        getDocs(collection(actorDb('board1'), 'users'))
    )

    assert.equal(snapshot.size, 6)
})

test('02 - Board can read missions', async () => {
    const snapshot = await assertSucceeds(
        getDoc(mission('board1'))
    )

    assert.equal(snapshot.exists(), true)
})

test('03 - Board can create missions', async () => {
    await assertSucceeds(
        setDoc(
            mission('board1', 'newMission'),
            missionData({
                title: 'Board Created Mission',
                createdBy: 'board1',
                createdAt: serverTimestamp()
            })
        )
    )

    const snapshot = await assertSucceeds(
        getDoc(mission('board1', 'newMission'))
    )

    assert.equal(snapshot.exists(), true)
})

test('04 - Board can edit missions', async () => {
    await assertSucceeds(
        updateDoc(mission('board1'), {
            title: 'Updated Board Mission',
            updatedAt: serverTimestamp()
        })
    )

    const snapshot = await assertSucceeds(
        getDoc(mission('board1'))
    )

    assert.equal(
        snapshot.data().title,
        'Updated Board Mission'
    )
})

test('05 - Board can archive missions', async () => {
    await assertSucceeds(
        updateDoc(mission('board1'), {
            active: false,
            updatedAt: serverTimestamp()
        })
    )

    const snapshot = await assertSucceeds(
        getDoc(mission('board1'))
    )

    assert.equal(snapshot.data().active, false)
})

test('06 - Board can restore missions', async () => {
    const ref = mission('board1', 'archivedMission')

    await assertSucceeds(
        updateDoc(ref, {
            active: true,
            updatedAt: serverTimestamp()
        })
    )

    const snapshot = await assertSucceeds(getDoc(ref))

    assert.equal(snapshot.data().active, true)
})

test('07 - Board can read activity history', async () => {
    const snapshot = await assertSucceeds(
        getDocs(collection(actorDb('board1'), 'activity'))
    )

    assert.equal(snapshot.size, 1)
})

// ========================================
// B — UNAUTHORIZED BOARD OPERATIONS
// ========================================

test('08 - Board cannot promote themselves to executive', async () => {
    await assertFails(
        updateDoc(profile('board1', 'board1'), {
            role: 'executive'
        })
    )
})

test('09 - Board cannot promote another crew member', async () => {
    await assertFails(
        updateDoc(profile('board1', 'volunteer1'), {
            role: 'executive'
        })
    )
})

test('10 - Board cannot approve pending applicants', async () => {
    await assertFails(
        updateDoc(profile('board1', 'applicant1'), {
            active: true,
            pendingApproval: false
        })
    )
})

test('11 - Board cannot decline pending applicants', async () => {
    await assertFails(
        updateDoc(profile('board1', 'applicant1'), {
            active: false,
            pendingApproval: false
        })
    )
})

test('12 - Board cannot deactivate crew members', async () => {
    await assertFails(
        updateDoc(profile('board1', 'volunteer1'), {
            active: false
        })
    )
})

test('13 - Board cannot reactivate crew members', async () => {
    await assertFails(
        updateDoc(profile('board1', 'inactiveVolunteer'), {
            active: true
        })
    )
})

test('14 - Board cannot edit another member name', async () => {
    await assertFails(
        updateDoc(profile('board1', 'volunteer1'), {
            displayName: 'Unauthorized Name'
        })
    )
})

test('15 - Board cannot create unauthorized crew profiles', async () => {
    await assertFails(
        setDoc(profile('board1', 'unauthorizedUser'), {
            displayName: 'Unauthorized Executive',
            role: 'executive',
            active: true,
            pendingApproval: false
        })
    )
})

test('16 - Board cannot delete crew profiles', async () => {
    await assertFails(
        deleteDoc(profile('board1', 'volunteer1'))
    )
})

test('17 - Board cannot modify existing activity records', async () => {
    await assertFails(
        updateDoc(activity('board1'), {
            action: 'completed'
        })
    )
})

test('18 - Board cannot delete activity records', async () => {
    await assertFails(
        deleteDoc(activity('board1'))
    )
})

// ========================================
// C — INACTIVE BOARD RESTRICTIONS
// ========================================

test('19 - Inactive board cannot read missions', async () => {
    await assertFails(
        getDoc(mission('inactiveBoard'))
    )
})

test('20 - Inactive board cannot create missions', async () => {
    await assertFails(
        setDoc(
            mission('inactiveBoard', 'unauthorizedMission'),
            missionData({ createdBy: 'inactiveBoard' })
        )
    )
})

test('21 - Inactive board cannot edit missions', async () => {
    await assertFails(
        updateDoc(mission('inactiveBoard'), {
            title: 'Unauthorized Mission Edit', updatedAt: serverTimestamp()
        })
    )
})

test('22 - Inactive board cannot read crew directory', async () => {
    await assertFails(
        getDocs(
            collection(actorDb('inactiveBoard'), 'users')
        )
    )
})

test('23 - Inactive board cannot read activity history', async () => {
    await assertFails(
        getDocs(
            collection(actorDb('inactiveBoard'), 'activity')
        )
    )
})

// D — EMAIL VERIFICATION ENFORCEMENT
function unverifiedDb(uid, claims = { email_verified: false }) {
    return env.authenticatedContext(uid, claims).firestore()
}

for (const uid of ['executive1', 'board1', 'volunteer1']) {
    test(`Unverified active ${uid} cannot read missions`, async () => {
        await assertFails(getDoc(doc(unverifiedDb(uid), 'tasks', 'testMission')))
    })
}

test('Missing email verification claim denies mission access', async () => {
    await assertFails(getDoc(doc(unverifiedDb('volunteer1', {}), 'tasks', 'testMission')))
})

test('Unverified executive cannot approve applicants', async () => {
    await assertFails(updateDoc(doc(unverifiedDb('executive1'), 'users', 'applicant1'), {
        active: true, pendingApproval: false
    }))
})

test('Unverified board cannot create missions', async () => {
    await assertFails(setDoc(doc(unverifiedDb('board1'), 'tasks', 'newMission'), missionData()))
})

test('Unverified board cannot edit missions', async () => {
    await assertFails(updateDoc(doc(unverifiedDb('board1'), 'tasks', 'testMission'), { title: 'Denied', updatedAt: serverTimestamp() }))
})

test('Unverified board cannot read crew directory', async () => {
    await assertFails(getDocs(collection(unverifiedDb('board1'), 'users')))
})

test('Unverified executive cannot read activity', async () => {
    await assertFails(getDocs(collection(unverifiedDb('executive1'), 'activity')))
})

test('Unverified user can read own profile', async () => {
    await assertSucceeds(getDoc(doc(unverifiedDb('volunteer1'), 'users', 'volunteer1')))
})

test('Unverified new user can create restricted pending profile', async () => {
    await assertSucceeds(setDoc(doc(unverifiedDb('newApplicant'), 'users', 'newApplicant'), {
        displayName: 'New Applicant', role: 'volunteer', active: false, pendingApproval: true
    }))
})

test('Unverified new user cannot register as active', async () => {
    await assertFails(setDoc(doc(unverifiedDb('newApplicant'), 'users', 'newApplicant'), {
        displayName: 'New Applicant', role: 'volunteer', active: true, pendingApproval: false
    }))
})

test('Verified pending applicant still cannot read missions', async () => {
    await assertFails(getDoc(mission('applicant1')))
})

test('Verified active volunteer can read missions', async () => {
    await assertSucceeds(getDoc(mission('volunteer1')))
})
