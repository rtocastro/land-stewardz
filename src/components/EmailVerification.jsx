
import { useEffect, useState } from 'react'

import {
  sendEmailVerification,
  reload,
  getIdToken,
  signOut
} from 'firebase/auth'

import { MailCheck } from 'lucide-react'

import { auth } from '../firebase'
import QuickThemeSwitcher from './QuickThemeSwitcher'

import './Login.css'
import './EmailVerification.css'

const RESEND_COOLDOWN = 60

export default function EmailVerification({
  user,
  onVerified
}) {
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [resendUntil, setResendUntil] = useState(0)
  const [now, setNow] = useState(Date.now())

  const cooldown = Math.max(
    0,
    Math.ceil((resendUntil - now) / 1000)
  )

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now())
    }, 1000)

    return () => window.clearInterval(timer)
  }, [])

  function getErrorMessage(err) {
    switch (err.code) {
      case 'auth/too-many-requests':
        return 'Too many requests. Please wait before trying again.'

      case 'auth/network-request-failed':
        return 'Network connection unavailable. Please try again.'

      case 'auth/user-token-expired':
      case 'auth/invalid-user-token':
        return 'Your session has expired. Please sign out and sign in again.'

      default:
        return 'Unable to complete this request. Please try again.'
    }
  }

  async function handleSendVerification() {
    if (busy || cooldown > 0) return

    setBusy('sending')
    setError('')
    setSuccess('')

    try {
      await sendEmailVerification(user)

      setNow(Date.now())
      setResendUntil(
        Date.now() + RESEND_COOLDOWN * 1000
      )

      setSuccess(
        'Verification email sent! Check your inbox and spam folder.'
      )
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy('')
    }
  }

  async function handleCheckVerification() {
    if (busy) return

    setBusy('checking')
    setError('')
    setSuccess('')

    try {
      await reload(user)

      if (auth.currentUser?.uid !== user.uid) {
        return
      }

      if (!user.emailVerified) {
        setError(
          'Your email has not been verified yet. Please open the verification link in your inbox.'
        )
        return
      }

      await getIdToken(user, true)

      if (auth.currentUser?.uid === user.uid) {
        onVerified(user.uid)
      }
    } catch (err) {
      setError(getErrorMessage(err))
    } finally {
      setBusy('')
    }
  }

  async function handleSignOut() {
    if (busy) return

    setBusy('signing-out')
    setError('')

    try {
      await signOut(auth)
    } catch {
      setError(
        'Unable to sign out. Please try again.'
      )
    } finally {
      setBusy('')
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

        <section className="login-card account-status-card email-verification-card">

          <div className="verification-icon">
            <MailCheck size={42} aria-hidden="true" />
          </div>

          <h2>LET'S PUT DOWN ROOTS!</h2>

          <span className="account-status-badge pending">
            EMAIL VERIFICATION REQUIRED
          </span>

          <p>
            Verify your email address before
            continuing with your crew account.
          </p>

          <div className="verification-address">
            {user.email}
          </div>

          <p className="verification-instructions">
            Send yourself a verification email,
            open the link, then return here.
          </p>

          {success && (
            <p
              className="verification-success"
              role="status"
            >
              {success}
            </p>
          )}

          {error && (
            <p className="login-error" role="alert">
              {error}
            </p>
          )}

          <div className="verification-actions">

            <button
              type="button"
              className="verification-primary"
              onClick={handleCheckVerification}
              disabled={Boolean(busy)}
            >
              {busy === 'checking'
                ? 'CHECKING EMAIL...'
                : "I'VE VERIFIED MY EMAIL ✓"}
            </button>

            <button
              type="button"
              className="verification-secondary"
              onClick={handleSendVerification}
              disabled={Boolean(busy) || cooldown > 0}
            >
              {busy === 'sending'
                ? 'SENDING EMAIL...'
                : cooldown > 0
                  ? `RESEND AVAILABLE IN ${cooldown}s`
                  : 'SEND VERIFICATION EMAIL'}
            </button>

          </div>

          <button
            type="button"
            className="login-secondary-button"
            onClick={handleSignOut}
            disabled={Boolean(busy)}
          >
            SIGN OUT
          </button>

        </section>
      </section>
    </main>
  )
}
