import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { manager, restartLogin } from '../auth'
import { useI18n } from '../i18n'

export default function Callback() {
  const nav = useNavigate()
  const { t } = useI18n()
  const [error, setError] = useState('')
  const ran = useRef(false) // StrictMode would otherwise consume the one-time code twice

  useEffect(() => {
    if (ran.current) return
    ran.current = true
    manager()
      .then((m) => m.signinCallback())
      .then((user) => nav(typeof user?.state === 'string' ? user.state : '/', { replace: true }))
      .catch((e) => {
        console.error('Sign-in callback failed:', e)
        setError(t('signInFailed'))
      })
  }, [nav]) // eslint-disable-line react-hooks/exhaustive-deps

  if (!error) return <p className="hint">{t('signingIn')}</p>
  return (
    <>
      <p className="error">{error}</p>
      <button onClick={() => restartLogin()}>{t('signInAgain')}</button>
    </>
  )
}
