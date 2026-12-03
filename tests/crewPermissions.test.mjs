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
import assert from 'node:assert/strict'

const PROJECT_ID = 'demo-land-stewardz-security'
const HOST = '127.0.0.1'
const PORT = 8081

let env

before(async () => {
    assert.equal(process.env.FIRESTORE_EMULATOR_HOST, `${HOST}:${PORT}`,
        'Safety check failed. Use the isolated security emulator.')
    env = await initializeTestEnvironment({
        projectId: PROJECT_ID,
        firestore: {
            host: HOST,
            port: PORT,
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

        await setDoc(doc(db, 'tasks', 'testMission'), {
            title: 'Test Mission',
            active: true,
            status: 'available',
            assignedTo: null
        })
    })
})

after(async () => {
    if (env) await env.cleanup()
})

function profile(actor, target) {
    const db = env.authenticatedContext(actor, { email_verified: true }).firestore()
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

    const db = env.authenticatedContext('volunteer1', { email_verified: true }).firestore()

    await assertFails(
        getDoc(doc(db, 'tasks', 'testMission'))
    )

    await assertSucceeds(
        getDoc(profile('volunteer1', 'volunteer1'))
    )
})


// VOLUNTEER REGISTRATION SECURITY

function pendingProfile(overrides = {}) {
    return {
        displayName: 'New Steward',
        role: 'volunteer',
        active: false,
        pendingApproval: true,
        ...overrides
    }
}

test('21 - New user can create their own pending profile', async () => {
    await assertSucceeds(
        setDoc(
            profile('applicant1', 'applicant1'),
            pendingProfile()
        )
    )
})

test('22 - Applicant cannot register as active', async () => {
    await assertFails(
        setDoc(
            profile('applicant1', 'applicant1'),
            pendingProfile({ active: true })
        )
    )
})

test('23 - Applicant cannot register as executive', async () => {
    await assertFails(
        setDoc(
            profile('applicant1', 'applicant1'),
            pendingProfile({ role: 'executive' })
        )
    )
})

test('24 - Applicant cannot register as board member', async () => {
    await assertFails(
        setDoc(
            profile('applicant1', 'applicant1'),
            pendingProfile({ role: 'board' })
        )
    )
})

test('25 - Applicant cannot bypass pending approval', async () => {
    await assertFails(
        setDoc(
            profile('applicant1', 'applicant1'),
            pendingProfile({ pendingApproval: false })
        )
    )
})

test('26 - Applicant cannot create another user profile', async () => {
    await assertFails(
        setDoc(
            profile('applicant1', 'applicant2'),
            pendingProfile()
        )
    )
})

test('27 - Registration rejects unauthorized fields', async () => {
    await assertFails(
        setDoc(
            profile('applicant1', 'applicant1'),
            pendingProfile({ permissions: 'all' })
        )
    )
})

test('28 - Applicant cannot approve themselves', async () => {
    const ref = profile('applicant1', 'applicant1')

    await assertSucceeds(
        setDoc(ref, pendingProfile())
    )

    await assertFails(
        updateDoc(ref, {
            active: true,
            pendingApproval: false
        })
    )
})

test('29 - Pending applicant cannot access missions', async () => {
    await assertSucceeds(
        setDoc(
            profile('applicant1', 'applicant1'),
            pendingProfile()
        )
    )

    const db = env.authenticatedContext(
        'applicant1'
    , { email_verified: true }).firestore()

    await assertFails(
        getDoc(doc(db, 'tasks', 'testMission'))
    )
})

test('30 - Applicant can read their own pending profile', async () => {
    const ref = profile('applicant1', 'applicant1')

    await assertSucceeds(
        setDoc(ref, pendingProfile())
    )

    await assertSucceeds(getDoc(ref))
})

test('31 - Executive can approve a pending applicant', async () => {
    await assertSucceeds(
        setDoc(
            profile('applicant1', 'applicant1'),
            pendingProfile()
        )
    )

    await assertSucceeds(
        updateDoc(
            profile('executive1', 'applicant1'),
            {
                active: true,
                pendingApproval: false
            }
        )
    )
})

test('32 - Board member cannot approve applicants', async () => {
    await assertSucceeds(
        setDoc(
            profile('applicant1', 'applicant1'),
            pendingProfile()
        )
    )

    await assertFails(
        updateDoc(
            profile('board1', 'applicant1'),
            {
                active: true,
                pendingApproval: false
            }
        )
    )
})

test('33 - Executive cannot activate a still-pending profile', async () => {
    await assertSucceeds(
        setDoc(
            profile('applicant1', 'applicant1'),
            pendingProfile()
        )
    )

    await assertFails(
        updateDoc(
            profile('executive1', 'applicant1'),
            { active: true }
        )
    )
})

test('34 - Unauthenticated registration is rejected', async () => {
    const db = env.unauthenticatedContext().firestore()

    await assertFails(
        setDoc(
            doc(db, 'users', 'applicant1'),
            pendingProfile()
        )
    )
})

test('35 - Existing volunteer profiles remain compatible', async () => {
    await assertSucceeds(
        updateDoc(
            profile('executive1', 'volunteer1'),
            { displayName: 'Existing Steward' }
        )
    )
})