import { useCallback, useEffect, useRef, useState } from 'react'
import { verifyEmail } from '../services/authService.js'

/** @typedef {import('../services/authService.js').VerifyEmailResponse} VerifyEmailResponse */

function EmailVerification() {
  /** @type {string | null} */
  const tokenFromUrl = new URLSearchParams(window.location.hash.slice(1)).get(
    'token',
  )
  const [token] = useState(tokenFromUrl)
  const [message, setMessage] = useState(() =>
    token
      ? 'Verifying your email address...'
      : 'This verification link is invalid or has expired.',
  )
  const [error, setError] = useState(!token)
  const [loading, setLoading] = useState(Boolean(token))
  const verificationStarted = useRef(false)
  const verificationInFlight = useRef(false)

  /** @type {(result: VerifyEmailResponse) => void} */
  const handleVerificationSuccess = useCallback((result) => {
    setError(false)
    setMessage(result.message)
  }, [])

  const runVerification = useCallback(async () => {
    if (!token || verificationInFlight.current) {
      return
    }

    verificationInFlight.current = true
    setLoading(true)
    setError(false)
    setMessage('Verifying your email address...')

    try {
      const result = await verifyEmail(token)
      handleVerificationSuccess(result)
    } catch (verificationError) {
      setError(true)
      setMessage(
        verificationError instanceof Error
          ? verificationError.message
          : 'Email verification could not be completed.',
      )
    } finally {
      verificationInFlight.current = false
      setLoading(false)
    }
  }, [handleVerificationSuccess, token])

  useEffect(() => {
    if (verificationStarted.current) {
      return
    }
    verificationStarted.current = true

    window.history.replaceState({}, '', '/verify-email')

    if (token) {
      void Promise.resolve().then(runVerification)
    }
  }, [runVerification, token])

  return (
    <main className="registration-page">
      <section className="form-panel" aria-label="Email verification">
        <div className="registration-card">
          <header className="registration-card__header">
            <h2>Verify your email</h2>
          </header>
          <p
            className={`form-message form-message--${error ? 'error' : 'success'}`}
            role={error ? 'alert' : 'status'}
          >
            {message}
          </p>
          {error && token && (
            <button
              className="register-button"
              type="button"
              onClick={() => void runVerification()}
              disabled={loading}
            >
              {loading ? 'Verifying...' : 'Retry verification'}
            </button>
          )}
        </div>
      </section>
    </main>
  )
}

export default EmailVerification
