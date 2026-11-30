import { useEffect, useState } from 'react'
import { api } from './api'
import { useI18n } from './i18n'

type State = 'loading' | 'unsupported' | 'needs-install' | 'denied' | 'off' | 'on'

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const isInstalled = () =>
  window.matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function keyToBytes(b64: string): Uint8Array<ArrayBuffer> {
  const raw = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  const out = new Uint8Array(new ArrayBuffer(raw.length))
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i)
  return out
}

/** Opt-in Web Push: tells you when your secret friend changes their wish list. */
export function Notifications({ token }: { token: string }) {
  const { t, lang } = useI18n()
  const [key, setKey] = useState<string | null>(null)
  const [state, setState] = useState<State>('loading')
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let alive = true
    api.config().then(async (cfg) => {
      if (!alive || !cfg.pushPublicKey) return // push not configured on this server: hide the section
      setKey(cfg.pushPublicKey)
      if (!pushSupported()) return setState(isIOS() && !isInstalled() ? 'needs-install' : 'unsupported')
      if (Notification.permission === 'denied') return setState('denied')
      const reg = await navigator.serviceWorker.getRegistration('/sw.js')
      const sub = await reg?.pushManager.getSubscription()
      if (sub && Notification.permission === 'granted') {
        api.subscribePush(token, sub.toJSON(), lang).catch(() => {}) // keep the server in sync (idempotent)
        return setState('on')
      }
      setState('off')
    }).catch(() => {})
    return () => { alive = false }
  }, [token, lang])

  if (!key || state === 'loading') return null

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setMsg('')
    try { await fn() } catch (e) { setMsg((e as Error).message || t('pushFailed')) } finally { setBusy(false) }
  }

  const enable = () => run(async () => {
    const perm = await Notification.requestPermission()
    if (perm !== 'granted') return setState(perm === 'denied' ? 'denied' : 'off')
    const reg = await navigator.serviceWorker.register('/sw.js')
    await navigator.serviceWorker.ready
    await (await reg.pushManager.getSubscription())?.unsubscribe() // a fresh one matches the server's current key
    let sub: PushSubscription
    try {
      sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(key!) })
    } catch {
      // The browser's own message is technical English; Brave is the usual cause (push is off by default there).
      const brave = await (navigator as Navigator & { brave?: { isBrave: () => Promise<boolean> } }).brave?.isBrave().catch(() => false)
      throw new Error(brave ? t('pushBrave') : t('pushFailed'))
    }
    await api.subscribePush(token, sub.toJSON(), lang)
    setState('on')
  })

  const disable = () => run(async () => {
    const sub = await (await navigator.serviceWorker.getRegistration('/sw.js'))?.pushManager.getSubscription()
    if (sub) {
      await api.unsubscribePush(token, sub.endpoint)
      await sub.unsubscribe()
    }
    setState('off')
  })

  const test = () => run(async () => { await api.testPush(token); setMsg(t('pushTestSent')) })

  return (
    <section aria-labelledby="push-h">
      <h2 id="push-h">{t('pushTitle')}</h2>
      <p className="hint">{t('pushIntro')}</p>
      {state === 'unsupported' && <p className="hint">{t('pushUnsupported')}</p>}
      {state === 'needs-install' && <p className="notice">{t('pushNeedsInstall')}</p>}
      {state === 'denied' && <p className="error">{t('pushDenied')}</p>}
      {state === 'off' && (
        <div className="row">
          <button type="button" onClick={enable} disabled={busy}>{t('pushEnable')}</button>
        </div>
      )}
      {state === 'on' && (
        <>
          <p role="status">✓ {t('pushOn')}</p>
          <div className="row">
            <button type="button" className="secondary" onClick={test} disabled={busy}>{t('pushTest')}</button>
            <button type="button" className="secondary" onClick={disable} disabled={busy}>{t('pushDisable')}</button>
          </div>
        </>
      )}
      {(state === 'off' || state === 'on') && <p className="hint" style={{ marginTop: 8 }}>{t('pushPrivacy')}</p>}
      <p className="hint" style={{ marginTop: 8 }}>{t('pushCooldown')}</p>
      {msg && <p className="hint" role="status">{msg}</p>}
    </section>
  )
}

/** Step-by-step instructions to put the page on the Home Screen (needed for notifications on iPhone). */
export function InstallGuide() {
  const { t } = useI18n()
  const installed = isInstalled()
  const steps = (keys: Parameters<typeof t>[0][]) => <ol className="steps">{keys.map((k) => <li key={k}>{t(k)}</li>)}</ol>
  return (
    <section id="install" aria-labelledby="install-h">
      <h2 id="install-h">{t('installTitle')}</h2>
      {installed ? (
        <p>✓ {t('installDone')}</p>
      ) : (
        <>
          <p className="hint">{t('installIntro')}</p>
          <details className="guide" open={isIOS()}>
            <summary>{t('installIosTitle')}</summary>
            {steps(['installIos1', 'installIos2', 'installIos3', 'installIos4'])}
          </details>
          <details className="guide" open={/android/i.test(navigator.userAgent)}>
            <summary>{t('installAndroidTitle')}</summary>
            {steps(['installAndroid1', 'installAndroid2', 'installAndroid3'])}
          </details>
          <details className="guide">
            <summary>{t('installDesktopTitle')}</summary>
            {steps(['installDesktop1'])}
          </details>
        </>
      )}
    </section>
  )
}
