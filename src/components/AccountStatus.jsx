
import { useState } from 'react'
import { signOut } from 'firebase/auth'

import {
    Sprout,
    ShieldAlert,
    UserPlus,
    AlertTriangle
} from 'lucide-react'

import { auth } from '../firebase'
import { createPendingCrewProfile } from '../services/crewRegistration'
import QuickThemeSwitcher from './QuickThemeSwitcher'

import './Login.css'

export default function AccountStatus({
    user,
    status,
    errorMessage = ''
}) {
    const [displayName, setDisplayName] = useState(
        user?.displayName || ''
    )

    const [saving, setSaving] = useState(false)
    const [error, setError] = useState('')

    const isPending = status === 'pending'
    const isMissing = status === 'missing'
    const isInactive = status === 'inactive'

    async function handleCompleteRegistration(event) {
        event.preventDefault()

        if (saving) return

        setError('')

        if (!displayName.trim()) {
            setError('Please enter your display name.')
            return
        }

        setSaving(true)

        try {
            await createPendingCrewProfile(
                user.uid,
                displayName
            )
        } catch (err) {
            console.error(
                'Profile creation failed:',
                err.code
            )

            setError(
                err.code === 'permission-denied'
                    ? 'Registration is currently unavailable. Please contact a homestead coordinator.'
                    : 'Unable to save your profile. Please check your connection and try again.'
            )
        } finally {
            setSaving(false)
        }
    }

    async function handleSignOut() {
        try {
            await signOut(auth)
        } catch {
            setError(
                'Unable to sign out. Please try again.'
            )
        }
    }

    return (
        <main className="login-page">
            <section className="login-shell">

                <div className="login-header">
                    <span className="eyebrow">
                        SUNBREWED HOMESTEAD PRESENTS
                    </span>

                    <h1>LAND STEWARDZ!</h1>

                    <p>
                        GROW FOOD. BUILD COMMUNITY. GET DIRTY.
                    </p>

                    <QuickThemeSwitcher />
                </div>

                <section
                    className="login-card account-status-card"
                    aria-live="polite"
                >
                    {isPending ? (
                        <>
                            <div className="account-status-icon pending">
                                <Sprout size={42} />
                            </div>

                            <h2>YOU'RE ALMOST IN!</h2>

                            <span className="account-status-badge pending">
                                PENDING APPROVAL
                            </span>

                            <p>
                                Your account has been planted.
                                A coordinator will help it grow.
                            </p>

                            <p>
                                Your dashboard will automatically
                                become available once a homestead
                                executive approves your account.
                            </p>
                        </>
                    ) : isMissing ? (
                        <>
                            <div className="account-status-icon pending">
                                <UserPlus size={42} />
                            </div>

                            <h2>COMPLETE REGISTRATION</h2>

                            <p>
                                Your sign-in account exists, but your
                                crew profile hasn't been created yet.
                            </p>

                            <form
                                className="profile-recovery-form"
                                onSubmit={handleCompleteRegistration}
                            >
                                <label htmlFor="recovery-name">
                                    Display name
                                </label>

                                <input
                                    id="recovery-name"
                                    value={displayName}
                                    onChange={event =>
                                        setDisplayName(
                                            event.target.value
                                        )
                                    }
                                    maxLength={100}
                                    autoComplete="name"
                                    disabled={saving}
                                    required
                                />

                                <button
                                    type="submit"
                                    disabled={saving}
                                >
                                    {saving
                                        ? 'SAVING PROFILE...'
                                        : 'COMPLETE REGISTRATION'}
                                </button>
                            </form>
                        </>
                    ) : isInactive ? (
                        <>
                            <div className="account-status-icon restricted">
                                <ShieldAlert size={42} />
                            </div>

                            <h2>ACCESS UNAVAILABLE</h2>

                            <span className="account-status-badge restricted">
                                INACTIVE ACCOUNT
                            </span>

                            <p>
                                This account is not currently active.
                                Please contact a homestead coordinator.
                            </p>
                        </>
                    ) : (
                        <>
                            <div className="account-status-icon restricted">
                                <AlertTriangle size={42} />
                            </div>

                            <h2>ACCESS UNAVAILABLE</h2>

                            <p role="alert">
                                {errorMessage ||
                                    'Unable to load your crew profile.'}
                            </p>

                            <button
                                type="button"
                                onClick={() =>
                                    window.location.reload()
                                }
                            >
                                TRY AGAIN
                            </button>
                        </>
                    )}

                    {error && (
                        <p
                            className="login-error"
                            role="alert"
                        >
                            {error}
                        </p>
                    )}

                    <button
                        type="button"
                        className="login-secondary-button"
                        onClick={handleSignOut}
                        disabled={saving}
                    >
                        SIGN OUT
                    </button>

                </section>
            </section>
        </main>
    )
}
