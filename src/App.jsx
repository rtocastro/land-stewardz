import { useEffect, useState } from 'react'

import {
    onAuthStateChanged,
    signOut
} from 'firebase/auth'

import {
    doc,
    collection,
    onSnapshot
} from 'firebase/firestore'

import { auth, db } from './firebase'

import Login from './components/Login'
import AccountStatus from './components/Accountstatus'
import VolunteerDashboard from './pages/VolunteerDashboard'
import ExecutiveDashboard from './pages/ExecutiveDashboard'

const VALID_ROLES = [
    'executive',
    'board',
    'volunteer'
]

export default function App() {
    const [user, setUser] = useState(null)
    const [profile, setProfile] = useState(null)
    const [loading, setLoading] = useState(true)
    const [error, setError] = useState('')

    const [accountStatus, setAccountStatus] = useState('loading')

    const [volunteerTasks, setVolunteerTasks] = useState([])
    const [volunteerTasksError, setVolunteerTasksError] = useState('')

    const userId = user?.uid
    const role = profile?.role

    const active =
        accountStatus === 'active' &&
        profile?.active === true

    // LIVE AUTHENTICATION AND PROFILE SYNCHRONIZATION

    useEffect(() => {
        let unsubscribeProfile = null
        let generation = 0

        const unsubscribeAuth = onAuthStateChanged(
            auth,
            currentUser => {
                generation += 1

                const currentGeneration = generation

                if (unsubscribeProfile) {
                    unsubscribeProfile()
                    unsubscribeProfile = null
                }

                setLoading(true)
                setError('')
                setProfile(null)
                setAccountStatus('loading')
                setUser(currentUser)
                setVolunteerTasks([])
                setVolunteerTasksError('')

                if (!currentUser) {
                    setAccountStatus('signed-out')
                    setLoading(false)
                    return
                }

                const profileRef = doc(
                    db,
                    'users',
                    currentUser.uid
                )

                unsubscribeProfile = onSnapshot(
                    profileRef,
                    { includeMetadataChanges: true },

                    snapshot => {
                        if (currentGeneration !== generation) {
                            return
                        }

                        // Do not treat an unconfirmed cached profile
                        // as proof of current account permissions.
                        if (
                            snapshot.metadata.fromCache ||
                            snapshot.metadata.hasPendingWrites
                        ) {
                            setProfile(null)
                            setAccountStatus('checking')
                            setLoading(false)
                            return
                        }

                        if (!snapshot.exists()) {
                            setProfile(null)
                            setAccountStatus('missing')
                            setError('')
                            setLoading(false)
                            return
                        }

                        const data = snapshot.data()

                        if (
                            !VALID_ROLES.includes(data.role) ||
                            typeof data.active !== 'boolean' ||
                            (
                                data.pendingApproval !== undefined &&
                                typeof data.pendingApproval !== 'boolean'
                            )
                        ) {
                            setProfile(null)
                            setAccountStatus('error')
                            setError(
                                'This account has an invalid crew profile.'
                            )
                        } else if (
                            data.pendingApproval === true &&
                            (
                                data.active !== false ||
                                data.role !== 'volunteer'
                            )
                        ) {
                            setProfile(null)
                            setAccountStatus('error')
                            setError(
                                'This account has an invalid approval status.'
                            )
                        } else if (data.pendingApproval === true) {
                            setProfile(null)
                            setAccountStatus('pending')
                            setError('')
                        } else if (data.active !== true) {
                            setProfile(null)
                            setAccountStatus('inactive')
                            setError('')
                        } else {
                            setProfile(data)
                            setAccountStatus('active')
                            setError('')
                        }

                        setLoading(false)
                    },

                    err => {
                        if (currentGeneration !== generation) {
                            return
                        }

                        console.error(
                            'Profile listener failed:',
                            err.code
                        )

                        setProfile(null)
                        setAccountStatus('error')
                        setError(
                            'Unable to load your crew profile.'
                        )
                        setLoading(false)
                    }
                )
            }
        )

        return () => {
            generation += 1

            unsubscribeAuth()

            if (unsubscribeProfile) {
                unsubscribeProfile()
            }
        }
    }, [])

    // LIVE VOLUNTEER MISSION SYNCHRONIZATION

    useEffect(() => {
        setVolunteerTasks([])
        setVolunteerTasksError('')

        if (!userId || role !== 'volunteer' || !active) {
            return
        }

        let cancelled = false

        const unsubscribe = onSnapshot(
            collection(db, 'tasks'),

            snapshot => {
                if (cancelled) return

                setVolunteerTasks(
                    snapshot.docs.map(document => ({
                        id: document.id,
                        ...document.data()
                    }))
                )

                setVolunteerTasksError('')
            },

            err => {
                if (cancelled) return

                console.error(
                    'Volunteer task listener failed:',
                    err
                )

                setVolunteerTasks([])
                setVolunteerTasksError(
                    'Unable to load volunteer tasks.'
                )
            }
        )

        return () => {
            cancelled = true
            unsubscribe()
        }
    }, [userId, role, active])

    // LOADING SCREEN

    if (loading) {
        return (
            <main style={{ padding: '24px' }}>
                <p>Checking crew credentials...</p>
            </main>
        )
    }

    // LOGIN AND REGISTRATION

    if (!user) {
        return <Login />
    }

    // WAITING FOR SERVER-CONFIRMED PERMISSIONS

    if (accountStatus === 'checking') {
        return (
            <main style={{ padding: '24px' }}>
                <h1>LAND STEWARDZ!</h1>

                <p>
                    Waiting for a connection to verify
                    your crew credentials...
                </p>

                <button onClick={() => signOut(auth)}>
                    Sign out
                </button>
            </main>
        )
    }

    // PENDING, MISSING, INACTIVE OR INVALID ACCOUNT

    if (!active || !profile) {
        return (
            <AccountStatus
                key={`${userId}-${accountStatus}`}
                user={user}
                status={accountStatus}
                errorMessage={error}
            />
        )
    }

    // EXECUTIVE DASHBOARD

    if (profile.role === 'executive') {
        return (
            <ExecutiveDashboard
                key={userId}
                profile={profile}
            />
        )
    }

    // VOLUNTEER DASHBOARD

    if (profile.role === 'volunteer') {
        return (
            <>
                {volunteerTasksError && (
                    <p role="alert">
                        {volunteerTasksError}
                    </p>
                )}

                <VolunteerDashboard
                    key={userId}
                    profile={profile}
                    tasks={volunteerTasks}
                    onSignOut={() => signOut(auth)}
                />
            </>
        )
    }

    // BOARD MEMBER DASHBOARD

    return (
        <main style={{ padding: '24px' }}>
            <h1>LAND STEWARDZ!</h1>

            <p>
                Welcome, {profile.displayName || 'Steward'}!
            </p>

            <p>Your role: {profile.role}</p>
            <p>Your dashboard is coming soon.</p>

            <button onClick={() => signOut(auth)}>
                Sign out
            </button>
        </main>
    )
}
