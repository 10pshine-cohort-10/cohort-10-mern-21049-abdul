import { useState } from 'react'
import { registerUser } from '../services/authService.js'

const initialValues = {
  fullName: '',
  email: '',
  password: '',
  confirmPassword: '',
}

function getUtf8ByteLength(value) {
  return new TextEncoder().encode(value).length
}

function RegistrationForm() {
  const [values, setValues] = useState(initialValues)
  const [visiblePasswords, setVisiblePasswords] = useState({
    password: false,
    confirmPassword: false,
  })
  const [loading, setLoading] = useState(false)
  const [errorTitle, setErrorTitle] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  function handleChange(event) {
    const { name, value } = event.target
    setValues((currentValues) => ({
      ...currentValues,
      [name]: value,
    }))
    setErrorTitle('')
    setErrorMessage('')
    setSuccessMessage('')
  }

  function validate(valuesToValidate) {
    if (
      !valuesToValidate.fullName.trim() ||
      !valuesToValidate.email.trim() ||
      !valuesToValidate.password ||
      !valuesToValidate.confirmPassword
    ) {
      return 'Please complete every field.'
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valuesToValidate.email.trim())) {
      return 'Please enter a valid email address.'
    }

    if (valuesToValidate.password.length < 8) {
      return 'Password must be at least 8 characters.'
    }

    if (getUtf8ByteLength(valuesToValidate.password) > 72) {
      return "Password must not exceed bcrypt's 72-byte limit."
    }

    if (valuesToValidate.password !== valuesToValidate.confirmPassword) {
      return 'Password and confirm password do not match.'
    }

    return ''
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setErrorTitle('')
    setErrorMessage('')
    setSuccessMessage('')

    const validationMessage = validate(values)
    if (validationMessage) {
      setErrorMessage(validationMessage)
      return
    }

    setLoading(true)

    try {
      const result = await registerUser({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        password: values.password,
        confirmPassword: values.confirmPassword,
      })

      setSuccessMessage(
        result.message ||
          `Welcome, ${result.user.fullName}. Your account is ready.`,
      )
      setValues(initialValues)
    } catch (error) {
      if (error.status === 409) {
        setErrorTitle('Email already registered')
        setErrorMessage(
          'An account with this email already exists. Please log in or use a different email address.',
        )
      } else {
        setErrorTitle('')
        setErrorMessage(error.message)
      }
    } finally {
      setLoading(false)
    }
  }

  function togglePasswordVisibility(fieldName) {
    setVisiblePasswords((currentValues) => ({
      ...currentValues,
      [fieldName]: !currentValues[fieldName],
    }))
  }

  return (
    <div className="registration-card">
      <header className="registration-card__header">
        <h2>Create your account</h2>
        <p>Join NoteNest and give your ideas a dependable home.</p>
      </header>

      <form className="registration-form" onSubmit={handleSubmit}>
        <div className="form-field">
          <label htmlFor="fullName">Full Name</label>
          <input
            className="form-input"
            id="fullName"
            name="fullName"
            type="text"
            autoComplete="name"
            placeholder="e.g., John Smith"
            value={values.fullName}
            onChange={handleChange}
            disabled={loading}
          />
        </div>

        <div className="form-field">
          <label htmlFor="email">Email Address</label>
          <input
            className="form-input"
            id="email"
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
          <label htmlFor="password">Password</label>
          <div className="password-input">
            <input
              className="form-input"
              id="password"
              name="password"
              type={visiblePasswords.password ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={values.password}
              onChange={handleChange}
              disabled={loading}
            />
            <button
              className="password-toggle"
              type="button"
              onClick={() => togglePasswordVisibility('password')}
              aria-label={
                visiblePasswords.password ? 'Hide password' : 'Show password'
              }
              aria-pressed={visiblePasswords.password}
            >
              {visiblePasswords.password ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        <div className="form-field">
          <label htmlFor="confirmPassword">Confirm Password</label>
          <div className="password-input">
            <input
              className="form-input"
              id="confirmPassword"
              name="confirmPassword"
              type={visiblePasswords.confirmPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Repeat your password"
              value={values.confirmPassword}
              onChange={handleChange}
              disabled={loading}
            />
            <button
              className="password-toggle"
              type="button"
              onClick={() => togglePasswordVisibility('confirmPassword')}
              aria-label={
                visiblePasswords.confirmPassword
                  ? 'Hide confirm password'
                  : 'Show confirm password'
              }
              aria-pressed={visiblePasswords.confirmPassword}
            >
              {visiblePasswords.confirmPassword ? 'Hide' : 'Show'}
            </button>
          </div>
        </div>

        {errorMessage && (
          <p className="form-message form-message--error" role="alert">
            {errorTitle && <strong>{errorTitle}</strong>}
            {errorTitle && <br />}
            {errorMessage}
          </p>
        )}

        {successMessage && (
          <p className="form-message form-message--success" role="status">
            {successMessage}
          </p>
        )}

        <button className="register-button" type="submit" disabled={loading}>
          {loading ? 'Creating account...' : 'Register'}
        </button>
      </form>

      <p className="registration-card__footer">
        Your account details stay private and secure. <br />
        Already have an account?{' '}
        <a href="#login">Log in</a>
      </p>
    </div>
  )
}

export default RegistrationForm
