import RegistrationForm from './components/RegistrationForm.jsx'
import EmailVerification from './components/EmailVerification.jsx'
import './App.css'

function App() {
  if (window.location.pathname === '/verify-email') {
    return <EmailVerification />
  }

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
              Create your account and keep important notes, plans and insights
              close at hand.
            </p>
          </div>

          <p className="brand-panel__footer">
            Private by design. Simple by choice.
          </p>
        </div>
      </section>

      <section className="form-panel" aria-label="Create a NoteNest account">
        <RegistrationForm />
      </section>
    </main>
  )
}

export default App
