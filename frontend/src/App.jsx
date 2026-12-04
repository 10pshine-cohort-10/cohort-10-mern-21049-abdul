import { useEffect, useState } from 'react'
import LoginForm from './components/LoginForm.jsx'
import RegistrationForm from './components/RegistrationForm.jsx'
import { getCurrentUser } from './services/authService.js'
import './App.css'

function App() {
  const [screen, setScreen] = useState(
    window.location.hash === '#register' ? 'register' : 'login',
  )
  const [user, setUser] = useState(null)
  const [checkingSession, setCheckingSession] = useState(true)
  const [sessionError, setSessionError] = useState('')

  useEffect(() => {
    let active = true

    function updateScreen() {
      setScreen(window.location.hash === '#register' ? 'register' : 'login')
    }

    window.addEventListener('hashchange', updateScreen)

    getCurrentUser()
      .then((currentUser) => {
        if (active && currentUser) {
          setUser(currentUser)
          setScreen('login')
        }
      })
      .catch((error) => {
        if (active) {
          setSessionError(error.message)
        }
      })
      .finally(() => {
        if (active) {
          setCheckingSession(false)
        }
      })

    return () => {
      active = false
      window.removeEventListener('hashchange', updateScreen)
    }
  }, [])

  function handleLoginSuccess(authenticatedUser) {
    setSessionError('')
    setUser(authenticatedUser)
  }

  function handleLogoutSuccess() {
    setUser(null)
    setSessionError('')
    setScreen('login')
    window.location.hash = '#login'
  }

  const isLoginScreen = screen === 'login' || user

  return (
    <main className="registration-page">
      <section className="brand-panel" aria-label="NoteNest introduction">
        <div className="brand-panel__content">
          <div className="brand-mark" aria-label="NoteNest">
            <span className="brand-mark__icon" aria-hidden="true">
              N
            </span>
            <span>NoteNest</span>
          </div>

          <div className="brand-message">
            <p className="brand-message__eyebrow">A better place for ideas</p>
            <h1>Organize every thought in one calm space.</h1>
            <p>
              {isLoginScreen
                ? 'Welcome back. Your important notes, plans and insights are close at hand.'
                : 'Create your account and keep important notes, plans and insights close at hand.'}
            </p>
          </div>

          <p className="brand-panel__footer">
            Private by design. Simple by choice.
          </p>
        </div>
      </section>

      <section
        className="form-panel"
        aria-label={
          isLoginScreen
            ? 'Log in to NoteNest'
            : 'Create a NoteNest account'
        }
      >
        {checkingSession ? (
          <div className="registration-card session-check" role="status">
            Checking your session...
          </div>
        ) : isLoginScreen ? (
          <LoginForm
            user={user}
            initialError={sessionError}
            onLoginSuccess={handleLoginSuccess}
            onLogoutSuccess={handleLogoutSuccess}
          />
        ) : (
          <RegistrationForm />
        )}
      </section>
    </main>
  )
}

export default App
