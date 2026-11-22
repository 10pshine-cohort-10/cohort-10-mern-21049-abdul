import { useState } from 'react'
import { loginUser, logoutUser } from '../services/authService.js'

function getUtf8ByteLength(value) {
  return new TextEncoder().encode(value).length
}

function LoginForm({
  user,
  initialError = '',
  onLoginSuccess,
  onLogoutSuccess,
}) {
  const [values, setValues] = useState({ email: '', password: '' })
  const [passwordVisible, setPasswordVisible] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorTitle, setErrorTitle] = useState('')
  const [errorMessage, setErrorMessage] = useState(initialError)

  function handleChange(event) {
    const { name, value } = event.target
    setValues((currentValues) => ({
      ...currentValues,
      [name]: value,
    }))
    setErrorTitle('')
    setErrorMessage('')
  }

  function validate() {
    if (!values.email.trim() || !values.password) {
      return 'Please enter your email address and password.'
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
      return 'Please enter a valid email address.'
    }

    if (getUtf8ByteLength(values.password) > 72) {
      return "Password must not exceed bcrypt's 72-byte limit."
    }

    return ''
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setErrorTitle('')
    setErrorMessage('')

    const validationMessage = validate()
    if (validationMessage) {
      setErrorMessage(validationMessage)
      return
    }

    setLoading(true)

    try {
      const result = await loginUser({
        email: values.email.trim(),
        password: values.password,
      })
      onLoginSuccess(result.user)
    } catch (error) {
      if (error.status === 401) {
        setErrorTitle('Unable to log in')
        setErrorMessage('The email address or password is incorrect.')
      } else {
        setErrorTitle('')
        setErrorMessage(error.message)
      }
    } finally {
      setLoading(false)
    }
  }

  async function handleLogout() {
    setLoading(true)
    setErrorTitle('')
    setErrorMessage('')

    try {
      await logoutUser()
      setValues({ email: '', password: '' })
      onLogoutSuccess()
    } catch (error) {
      setErrorMessage(error.message)
    } finally {
      setLoading(false)
    }
  }

  if (user) {
    return (
      <div className="registration-card">
        <div className="login-welcome">
          <h2>Welcome back, {user.fullName}.</h2>
          <p>
            You're signed in to NoteNest. Your notes dashboard will be available
            here soon.
          </p>
          {errorMessage && (
            <p className="form-message form-message--error" role="alert">
              {errorMessage}
            </p>
          )}
          <button
            className="login-button"
            type="button"
            onClick={handleLogout}
            disabled={loading}
          >
            {loading ? 'Logging out...' : 'Log out'}
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="registration-card">
      <header className="registration-card__header">
        <h2>Welcome back</h2>
        <p>Log in to pick up where your ideas left off.</p>
      </header>

      <form
        className="registration-form"
        noValidate
        onSubmit={handleSubmit}
      >
        <div className="form-field">
          <label htmlFor="loginEmail">Email Address</label>
          <input
            className="form-input"
            id="loginEmail"
            name="email"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={values.email}
            onChange={handleChange}
            disabled={loading}
          />
        </div>

        <div className="form-field">
          <label htmlFor="loginPassword">Password</label>
          <div className="password-input">
            <input
              className="form-input"
              id="loginPassword"
              name="password"
              type={passwordVisible ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              value={values.password}
              onChange={handleChange}
              disabled={loading}
            />
            <button
              className="password-toggle"
              type="button"
              onClick={() => setPasswordVisible((visible) => !visible)}
              aria-label={passwordVisible ? 'Hide password' : 'Show password'}
              aria-pressed={passwordVisible}
            >
              {passwordVisible ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        {errorMessage && (
          <p className="form-message form-message--error" role="alert">
            {errorTitle && (
              <strong>
                {errorTitle}
                <br />
              </strong>
            )}
            {errorMessage}
          </p>
        )}

        <button className="login-button" type="submit" disabled={loading}>
          {loading ? 'Logging in...' : 'Log in'}
        </button>
      </form>

      <p className="registration-card__footer">
        Don’t have an account? <a href="#register">Create one</a>
      </p>
    </div>
  )
}

export default LoginForm
