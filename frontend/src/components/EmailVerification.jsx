import { useEffect, useRef, useState } from 'react'
import { verifyEmail } from '../services/authService.js'

function EmailVerification() {
  const [token] = useState(() =>
    new URLSearchParams(window.location.hash.slice(1)).get('token'),
  )
  const [message, setMessage] = useState(() =>
    token
      ? 'Verifying your email address...'
      : 'This verification link is invalid or has expired.',
  )
  const [error, setError] = useState(!token)
  const verificationStarted = useRef(false)

  useEffect(() => {
    if (verificationStarted.current) {
      return
    }
    verificationStarted.current = true

    window.history.replaceState({}, '', '/verify-email')

    if (!token) {
      return
    }

    verifyEmail(token)
      .then((result) => setMessage(result.message))
      .catch((verificationError) => {
        setError(true)
        setMessage(verificationError.message)
      })
  }, [token])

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
        </div>
      </section>
    </main>
  )
}

export default EmailVerification
