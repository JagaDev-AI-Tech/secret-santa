import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Link, Route, Routes, useLocation } from 'react-router-dom'
import './index.css'
import Home from './pages/Home'
import Admin from './pages/Admin'
import Participant from './pages/Participant'
import Callback from './pages/Callback'
import { AuthProvider, RequireAuth, logout, useAccount } from './auth'
import { I18nProvider, useI18n, type Lang } from './i18n'
import { useTheme } from './theme'

function Mark() {
  return (
    <svg viewBox="0 0 26 26" aria-hidden="true">
      <path d="M2 2h16l6 6v16H2z" fill="#ffe27a" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
      <path d="M18 2v6h6" fill="#f0c944" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
    </svg>
  )
}

const Sun = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
  </svg>
)
const Moon = () => (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
  </svg>
)

function Prefs() {
  const { lang, setLang, t } = useI18n()
  const { theme, toggle } = useTheme()
  const label = theme === 'dark' ? t('switchToLight') : t('switchToDark')
  return (
    <span className="prefs">
      <select aria-label={t('language')} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
        <option value="es">Español</option>
        <option value="en">English</option>
      </select>
      <button className="icon-btn secondary" onClick={toggle} aria-label={label} title={label}>
        {theme === 'dark' ? <Sun /> : <Moon />}
      </button>
    </span>
  )
}

function Header() {
  const account = useAccount()
  const { t } = useI18n()
  // Guests (private /p/ links) have no account: the home page is organizer-only, so don't link to it.
  const isGuest = useLocation().pathname.startsWith('/p/')
  return (
    <header className="top">
      {isGuest ? (
        <span className="mark"><Mark />{t('brand')}</span>
      ) : (
        <Link to="/" className="mark"><Mark />{t('brand')}</Link>
      )}
      <span className="who">
        <Prefs />
        {account && (
          <>
            <span className="hint">{account.email}</span>
            <button className="small secondary" onClick={() => logout()}>{t('signOut')}</button>
          </>
        )}
      </span>
    </header>
  )
}

function NotFound() {
  const { t } = useI18n()
  return <p>{t('notFound')} <Link to="/">{t('goHome')}</Link></p>
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <I18nProvider>
      <AuthProvider>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<RequireAuth><Home /></RequireAuth>} />
          <Route path="/grupo/:id" element={<RequireAuth><Admin /></RequireAuth>} />
          <Route path="/auth/callback" element={<Callback />} />
          <Route path="/p/:token" element={<Participant />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      </AuthProvider>
      </I18nProvider>
    </BrowserRouter>
  </StrictMode>,
)
