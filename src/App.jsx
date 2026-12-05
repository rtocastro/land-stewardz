
import { Component, lazy, Suspense, useEffect, useState } from 'react'

import {
  onAuthStateChanged,
  onIdTokenChanged,
  reload,
  getIdTokenResult,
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
import EmailVerification from './components/EmailVerification'



const VolunteerDashboard = lazy(() => import('./pages/VolunteerDashboard'))
const ExecutiveDashboard = lazy(() => import('./pages/ExecutiveDashboard'))

class DashboardLoadBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error) { console.error('Dashboard failed to load:', error) }
  render() {
    if (this.state.failed) return (
      <main style={{ padding: '24px' }}>
        <p role="alert">Unable to load this dashboard. Reload to try again.</p>
        <button onClick={() => window.location.reload()}>Reload app</button>
        <button onClick={() => signOut(auth)}>Sign out</button>
      </main>
    )
    return this.props.children
  }
}

function DashboardLoading() {
  return <main style={{ padding: '24px' }}><p role="status">Loading your homestead dashboard...</p><button onClick={() => signOut(auth)}>Sign out</button></main>
}

const VALID_ROLES = [
  'executive',
  'board',
  'volunteer'
]

const AUTH_RECHECK_INTERVAL = 5 * 60 * 1000
const AUTH_RECHECK_MINIMUM = 30 * 1000

const INVALID_SESSION_CODES = [
  'auth/user-disabled',
  'auth/user-not-found',
  'auth/user-token-expired',
  'auth/invalid-user-token'
]

export default function App() {
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [verifiedUserId, setVerifiedUserId] = useState(null)

  const [authStatus, setAuthStatus] = useState('checking')
  const [authRetry, setAuthRetry] = useState(0)

  const [accountStatus, setAccountStatus] = useState('loading')

  const [volunteerTasks, setVolunteerTasks] = useState([])
  const [volunteerTasksError, setVolunteerTasksError] = useState('')

  const userId = user?.uid
  const role = profile?.role

  const emailVerified =
    Boolean(userId) &&
    verifiedUserId === userId

  const active =
    authStatus === 'ready' &&
    emailVerified &&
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
        setAuthStatus('checking')
        setUser(currentUser)
        setVerifiedUserId(null)

        setVolunteerTasks([])
        setVolunteerTasksError('')

        if (!currentUser) {
          setAccountStatus('signed-out')
          setAuthStatus('signed-out')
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

            // Cached permissions are not sufficient
            // to authorize dashboard access.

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

  // AUTHENTICATION REVALIDATION

  useEffect(() => {
    if (!user) return

    let cancelled = false
    let running = false
    let lastChecked = 0

    function isCurrentSession() {
      return (
        !cancelled &&
        auth.currentUser === user
      )
    }

    async function revalidateAuth(force = false) {
      if (!isCurrentSession() || running) {
        return
      }

      if (
        !force &&
        Date.now() - lastChecked < AUTH_RECHECK_MINIMUM
      ) {
        return
      }

      running = true

      try {
        await reload(user)

        if (!isCurrentSession()) return

        const token = await getIdTokenResult(
          user,
          true
        )

        if (!isCurrentSession()) return

        const verified =
          user.emailVerified === true &&
          token.claims.email_verified === true

        setVerifiedUserId(
          verified ? user.uid : null
        )

        setAuthStatus('ready')

      } catch (err) {
        if (!isCurrentSession()) return

        console.error(
          'Authentication revalidation failed:',
          err.code
        )

        setVerifiedUserId(null)
        setAuthStatus('checking')

        if (INVALID_SESSION_CODES.includes(err.code)) {
          try {
            if (isCurrentSession()) {
              await signOut(auth)
            }
          } catch (signOutError) {
            console.error(
              'Session sign-out failed:',
              signOutError.code
            )
          }
        }

      } finally {
        running = false
        lastChecked = Date.now()
      }
    }

    // Validate the session when first loaded.

    revalidateAuth(true)

    // Observe token changes without forcing
    // another refresh inside the listener.

    const unsubscribeToken = onIdTokenChanged(
      auth,
      async currentUser => {
        if (
          !isCurrentSession() ||
          currentUser !== user ||
          running
        ) {
          return
        }

        try {
          const token = await getIdTokenResult(
            currentUser
          )

          if (!isCurrentSession() || running) {
            return
          }

          if (
            currentUser.emailVerified !== true ||
            token.claims.email_verified !== true
          ) {
            setVerifiedUserId(null)
          }

        } catch (err) {
          if (!isCurrentSession()) return

          console.error(
            'Token validation failed:',
            err.code
          )

          setVerifiedUserId(null)
          setAuthStatus('checking')
        }
      }
    )

    // Periodically revalidate while the app is visible.

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        revalidateAuth()
      }
    }, AUTH_RECHECK_INTERVAL)

    // Revalidate when returning to the app.

    function handleVisibilityChange() {
      if (document.visibilityState === 'visible') {
        revalidateAuth()
      }
    }

    function handleFocus() {
      revalidateAuth()
    }

    function handleOnline() {
      revalidateAuth(true)
    }

    function handleOffline() {
      if (!isCurrentSession()) return

      setVerifiedUserId(null)
      setAuthStatus('checking')
    }

    document.addEventListener(
      'visibilitychange',
      handleVisibilityChange
    )

    window.addEventListener('focus', handleFocus)
    window.addEventListener('online', handleOnline)
    window.addEventListener('offline', handleOffline)

    return () => {
      cancelled = true

      unsubscribeToken()

      window.clearInterval(timer)

      document.removeEventListener(
        'visibilitychange',
        handleVisibilityChange
      )

      window.removeEventListener('focus', handleFocus)
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('offline', handleOffline)
    }
  }, [user, authRetry])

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
        <p role="status">
          Checking crew credentials...
        </p>
      </main>
    )
  }

  // LOGIN AND REGISTRATION

  if (!user) {
    return <Login />
  }

  // WAITING FOR SERVER-CONFIRMED AUTHENTICATION

  if (authStatus !== 'ready') {
    return (
      <main style={{ padding: '24px' }}>
        <h1>LAND STEWARDZ!</h1>

        <p role="status">
          Waiting for a connection to verify
          your crew credentials...
        </p>

        <button
          onClick={() => setAuthRetry(value => value + 1)}
        >
          Try again
        </button>

        <button onClick={() => signOut(auth)}>
          Sign out
        </button>
      </main>
    )
  }

  // EMAIL VERIFICATION GATE

  if (!emailVerified) {
    return (
      <EmailVerification
        key={userId}
        user={user}
        onVerified={uid => {
          if (
            auth.currentUser === user &&
            user.uid === uid &&
            user.emailVerified
          ) {
            setVerifiedUserId(null)
            setAuthStatus('checking')
            setAuthRetry(value => value + 1)
          }
        }}
      />
    )
  }

  // WAITING FOR SERVER-CONFIRMED PERMISSIONS

  if (accountStatus === 'checking') {
    return (
      <main style={{ padding: '24px' }}>
        <h1>LAND STEWARDZ!</h1>

        <p role="status">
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

  // SHARED COORDINATOR DASHBOARD

  if (
    profile.role === 'executive' ||
    profile.role === 'board'
  ) {
    return (
      <DashboardLoadBoundary key={`${userId}-${profile.role}`}><Suspense fallback={<DashboardLoading />}>
      <ExecutiveDashboard
        key={`${userId}-${profile.role}`}
        profile={profile}
      />
      </Suspense></DashboardLoadBoundary>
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

        <DashboardLoadBoundary key={userId}><Suspense fallback={<DashboardLoading />}>
        <VolunteerDashboard
          key={userId}
          profile={profile}
          tasks={volunteerTasks}
          onSignOut={() => signOut(auth)}
        />
        </Suspense></DashboardLoadBoundary>
      </>
    )
  }

  // UNRECOGNIZED ROLE — FAIL CLOSED

  return (
    <AccountStatus
      key={`${userId}-invalid-role`}
      user={user}
      status="error"
      errorMessage="Unrecognized crew role."
    />
  )
}
