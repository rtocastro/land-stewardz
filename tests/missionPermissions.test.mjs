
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
    serverTimestamp, writeBatch, Timestamp, deleteField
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


for (const uid of ['executive1','board1']) {
    test(`${uid} cannot delete a mission`, async () => assertFails(deleteDoc(mission(uid))))
    test(`${uid} cannot bypass claim activity`, async () => assertFails(updateDoc(mission(uid), {
        status: 'in-progress', assignedTo: uid, claimedAt: serverTimestamp(), updatedAt: serverTimestamp()
    })))
    for (const patch of [{title:''},{difficulty:'Easy'},{estimatedMinutes:0},{createdBy:'someoneElse'},{status:'completed'},{assignedTo:'someoneElse'},{lastActivityId:'fake'},{completedAt:serverTimestamp()},{extra:true}]) {
        test(`${uid} rejects edit ${Object.keys(patch)[0]}`, async () => assertFails(updateDoc(mission(uid), {...patch, updatedAt:serverTimestamp()})))
    }
    for (const patch of [{title:''},{category:'invalid'},{estimatedMinutes:1441},{active:false},{status:'completed'},{assignedTo:uid},{createdBy:'other'},{extra:true},{recurrence:{type:'daily'}},{recurrence:{...missionData().recurrence,type:'rolling',repeatEveryHours:0}}]) {
        test(`${uid} rejects creation ${Object.keys(patch)[0]}`, async () => assertFails(setDoc(mission(uid,'new'),missionData({createdBy:uid,...patch}))))
    }
    for (const recurrence of [missionData().recurrence,{...missionData().recurrence,type:'daily',resetHour:7,resetMinute:0,resetTime:'07:00'},{...missionData().recurrence,type:'rolling',repeatEveryHours:24}]) {
        test(`${uid} creates ${recurrence.type}`, async () => assertSucceeds(setDoc(mission(uid,'new'),missionData({createdBy:uid,recurrence}))))
    }
}
for (const uid of ['executive1','board1','volunteer1']) {
    test(`${uid} claims and completes with activity`, async () => {
        const db=actorDb(uid), ref=doc(db,'tasks','testMission');
        const batch=writeBatch(db);
        batch.update(ref,{status:'in-progress',assignedTo:uid,claimedAt:serverTimestamp(),updatedAt:serverTimestamp(),lastActivityId:'claim'});
        batch.set(doc(db,'activity','claim'),{taskId:'testMission',taskTitle:'Security Test Mission',category:'Gardening',action:'claimed',userId:uid,previousStatus:'available',newStatus:'in-progress',claimedAt:serverTimestamp(),createdAt:serverTimestamp()});
        await assertSucceeds(batch.commit());
        const claimedAt=(await getDoc(ref)).data().claimedAt;
        const finish=writeBatch(db);
        finish.update(ref,{status:'completed',completedBy:uid,completedAt:serverTimestamp(),updatedAt:serverTimestamp(),lastActivityId:'finish'});
        finish.set(doc(db,'activity','finish'),{taskId:'testMission',taskTitle:'Security Test Mission',category:'Gardening',action:'completed',userId:uid,previousStatus:'in-progress',newStatus:'completed',claimedAt,createdAt:serverTimestamp()});
        await assertSucceeds(finish.commit());
    });
}
test('Volunteer cannot create mission',async()=>assertFails(setDoc(mission('volunteer1','new'),missionData({createdBy:'volunteer1'}))));
test('Volunteer cannot edit mission details',async()=>assertFails(updateDoc(mission('volunteer1'),{title:'Changed',updatedAt:serverTimestamp()})));
test('Board cannot fabricate activity alone',async()=>assertFails(setDoc(activity('board1','fake'),{taskId:'testMission',taskTitle:'Security Test Mission',category:'Gardening',action:'claimed',userId:'board1',previousStatus:'available',newStatus:'in-progress',claimedAt:serverTimestamp(),createdAt:serverTimestamp()})));
test('Unknown collection denied',async()=>assertFails(setDoc(doc(actorDb('executive1'),'unknown','test'),{value:true})));


// Recurrence regression: use historical fixtures, never change the host clock.
for (const uid of ['executive1','board1','volunteer1']) {
    for (const type of ['daily','rolling']) {
        test(`${uid} schedules and resets due ${type} mission`, async () => {
            const completedAt = Timestamp.fromDate(new Date('2020-01-15T18:00:00Z'));
            const next = Timestamp.fromDate(new Date(type === 'daily' ? '2020-01-16T15:00:00Z' : '2020-01-15T19:00:00Z'));
            const recurrence = {...missionData().recurrence, type, ...(type === 'daily' ? {resetHour:7,resetMinute:0,resetTime:'07:00'} : {repeatEveryHours:1})};
            await env.withSecurityRulesDisabled(async context => {
                await setDoc(doc(context.firestore(),'tasks','testMission'), missionData({recurrence,status:'completed',assignedTo:uid,completedBy:uid,completedAt,claimedAt:completedAt}));
            });
            const ref = mission(uid);
            await assertFails(updateDoc(ref,{nextAvailableAt:Timestamp.fromMillis(next.toMillis()+60000),updatedAt:serverTimestamp()}));
            await assertSucceeds(updateDoc(ref,{nextAvailableAt:next,updatedAt:serverTimestamp()}));
            await assertSucceeds(updateDoc(ref,{status:'available',assignedTo:null,claimedAt:null,completedAt:null,completedBy:null,nextAvailableAt:deleteField(),updatedAt:serverTimestamp()}));
            const data = (await getDoc(ref)).data();
            assert.equal(data.status,'available');
            assert.equal(data.assignedTo,null);
            assert.equal('nextAvailableAt' in data,false);
        });
    }
    test(`${uid} cannot schedule a completed one-time mission`, async () => {
        await env.withSecurityRulesDisabled(async context => {
            await setDoc(doc(context.firestore(),'tasks','testMission'),missionData({status:'completed',assignedTo:uid,completedBy:uid,completedAt:Timestamp.now()}));
        });
        await assertFails(updateDoc(mission(uid),{nextAvailableAt:null,updatedAt:serverTimestamp()}));
    });
    test(`${uid} cannot reset a rolling mission early`, async () => {
        const completedAt = Timestamp.now();
        await env.withSecurityRulesDisabled(async context => {
            await setDoc(doc(context.firestore(),'tasks','testMission'),missionData({status:'completed',assignedTo:uid,completedBy:uid,completedAt,claimedAt:completedAt,recurrence:{...missionData().recurrence,type:'rolling',repeatEveryHours:24},nextAvailableAt:new Timestamp(completedAt.seconds+86400,completedAt.nanoseconds)}));
        });
        await assertFails(updateDoc(mission(uid),{status:'available',assignedTo:null,claimedAt:null,completedAt:null,completedBy:null,nextAvailableAt:deleteField(),updatedAt:serverTimestamp()}));
    });
}
