
import { useState } from 'react'

import {
    signInWithEmailAndPassword,
    createUserWithEmailAndPassword
} from 'firebase/auth'

import { auth } from '../firebase'
import { createPendingCrewProfile } from '../services/crewRegistration'
import QuickThemeSwitcher from './QuickThemeSwitcher'

import './Login.css'

export default function Login() {
    const [mode, setMode] = useState('login')

    const [displayName, setDisplayName] = useState('')
    const [email, setEmail] = useState('')
    const [password, setPassword] = useState('')
    const [confirmPassword, setConfirmPassword] = useState('')

    const [error, setError] = useState('')
    const [loading, setLoading] = useState(false)

    const isRegistering = mode === 'register'

    function switchMode() {
        setMode(current =>
            current === 'login' ? 'register' : 'login'
        )

        setError('')
        setPassword('')
        setConfirmPassword('')
    }

    async function handleSubmit(event) {
        event.preventDefault()

        if (loading) return

        setError('')

        if (isRegistering) {
            if (!displayName.trim()) {
                setError('Please enter your display name.')
                return
            }

            if (password.length < 8) {
                setError(
                    'Your password must contain at least 8 characters.'
                )
                return
            }

            if (password !== confirmPassword) {
                setError('Your passwords do not match.')
                return
            }
        }

        setLoading(true)

        try {
            if (isRegistering) {
                const credential =
                    await createUserWithEmailAndPassword(
                        auth,
                        email.trim(),
                        password
                    )

                await createPendingCrewProfile(
                    credential.user.uid,
                    displayName
                )

            } else {
                await signInWithEmailAndPassword(
                    auth,
                    email.trim(),
                    password
                )
            }

        } catch (err) {
            console.error(
                'Authentication failed:',
                err.code
            )

            switch (err.code) {
                case 'auth/email-already-in-use':
                    setError(
                        'An account may already exist. Try signing in.'
                    )
                    break

                case 'auth/invalid-email':
                    setError(
                        'Please enter a valid email address.'
                    )
                    break

                case 'auth/weak-password':
                    setError(
                        'Please choose a stronger password.'
                    )
                    break

                case 'auth/too-many-requests':
                    setError(
                        'Too many attempts. Please try again later.'
                    )
                    break

                case 'auth/network-request-failed':
                    setError(
                        'Network connection unavailable. Please try again.'
                    )
                    break

                default:
                    setError(
                        isRegistering
                            ? 'Unable to complete registration. If your account was created, sign in to finish your profile.'
                            : 'Unable to sign in. Check your email and password.'
                    )
            }

        } finally {
            setLoading(false)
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

                <form
                    className="login-card"
                    onSubmit={handleSubmit}
                >
                    <h2>
                        {isRegistering
                            ? 'JOIN THE CREW!'
                            : 'CREW CHECK-IN'}
                    </h2>

                    <p>
                        {isRegistering
                            ? 'Good things grow together.'
                            : 'Sign in to your homestead account.'}
                    </p>

                    {isRegistering && (
                        <>
                            <label htmlFor="display-name">
                                Display name
                            </label>

                            <input
                                id="display-name"
                                type="text"
                                autoComplete="name"
                                maxLength={100}
                                value={displayName}
                                onChange={event =>
                                    setDisplayName(
                                        event.target.value
                                    )
                                }
                                disabled={loading}
                                required
                            />
                        </>
                    )}

                    <label htmlFor="email">
                        Email address
                    </label>

                    <input
                        id="email"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={event =>
                            setEmail(event.target.value)
                        }
                        disabled={loading}
                        required
                    />

                    <label htmlFor="password">
                        Password
                    </label>

                    <input
                        id="password"
                        type="password"
                        autoComplete={
                            isRegistering
                                ? 'new-password'
                                : 'current-password'
                        }
                        value={password}
                        onChange={event =>
                            setPassword(event.target.value)
                        }
                        minLength={
                            isRegistering ? 8 : undefined
                        }
                        disabled={loading}
                        required
                    />

                    {isRegistering && (
                        <>
                            <label htmlFor="confirm-password">
                                Confirm password
                            </label>

                            <input
                                id="confirm-password"
                                type="password"
                                autoComplete="new-password"
                                value={confirmPassword}
                                onChange={event =>
                                    setConfirmPassword(
                                        event.target.value
                                    )
                                }
                                minLength={8}
                                disabled={loading}
                                required
                            />

                            <div className="registration-notice">
                                <strong>
                                    GOOD THINGS TAKE TIME.
                                </strong>

                                <p>
                                    Your account must be approved by
                                    a homestead executive before you
                                    can begin claiming missions.
                                </p>
                            </div>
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
                        type="submit"
                        disabled={loading}
                    >
                        {loading
                            ? isRegistering
                                ? 'PLANTING YOUR ACCOUNT...'
                                : 'CHECKING IN...'
                            : isRegistering
                                ? "LET'S GROW!"
                                : "LET'S GET TO WORK →"}
                    </button>

                    <div className="login-mode-switch">
                        <p>
                            {isRegistering
                                ? 'Already part of the crew?'
                                : 'New to the homestead?'}
                        </p>

                        <button
                            type="button"
                            className="login-secondary-button"
                            onClick={switchMode}
                            disabled={loading}
                        >
                            {isRegistering
                                ? 'BACK TO SIGN IN'
                                : 'JOIN THE CREW'}
                        </button>
                    </div>

                </form>
            </section>
        </main>
    )
}
