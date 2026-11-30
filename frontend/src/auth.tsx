import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { UserManager, WebStorageStateStore } from 'oidc-client-ts'
import { useI18n } from './i18n'

// Keycloak settings come from the backend at runtime, so the same build works on any server.
let managerPromise: Promise<UserManager> | null = null
export function manager(): Promise<UserManager> {
  managerPromise ??= fetch('/api/config')
    .then((r) => r.json())
    .then(
      (cfg) =>
        new UserManager({
          authority: cfg.issuer,
          client_id: cfg.clientId,
          redirect_uri: `${window.location.origin}/auth/callback`,
          post_logout_redirect_uri: window.location.origin,
          response_type: 'code', // Authorization Code + PKCE (oidc-client-ts always sends S256)
          scope: 'openid email profile',
          automaticSilentRenew: true,
          userStore: new WebStorageStateStore({ store: window.localStorage }),
        }),
    )
  return managerPromise
}

export async function getToken(): Promise<string | null> {
  const user = await (await manager()).getUser()
  return user && !user.expired ? user.access_token : null
}

// Only one redirect (in or out) may be in flight: two competing navigations make Keycloak
// invalidate the authorization code ("invalid_code") and break both flows.
let redirecting = false

export async function login(returnTo = window.location.pathname) {
  if (redirecting) return
  redirecting = true
  try {
    await (await manager()).signinRedirect({ state: returnTo })
  } catch (e) {
    redirecting = false
    throw e
  }
}

/** Clears any half-finished login attempt and starts a fresh one. */
export async function restartLogin() {
  const m = await manager()
  await m.removeUser()
  await m.clearStaleState()
  redirecting = false
  await login('/')
}

export async function logout() {
  if (redirecting) return
  redirecting = true // from here on, RequireAuth must not start a new login
  const m = await manager()
  // If the stored session is stale (e.g. Keycloak was reset), its id_token is rejected at the
  // logout endpoint with "Invalid parameter: id_token_hint". Detect that and just clear locally.
  let valid = false
  const token = await getToken()
  if (token) {
    try {
      valid = (await fetch('/api/auth/me', { headers: { Authorization: `Bearer ${token}` } })).ok
    } catch { /* backend unreachable: treat as stale */ }
  }
  if (!valid) {
    await m.removeUser()
    window.location.assign('/')
    return
  }
  try {
    await m.signoutRedirect()
  } catch (e) {
    redirecting = false
    throw e
  }
}

type Account = { email: string; name: string }
// undefined = still checking, null = signed out
const Ctx = createContext<Account | null | undefined>(undefined)
export const useAccount = () => useContext(Ctx)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [account, setAccount] = useState<Account | null | undefined>(undefined)
  const { pathname } = useLocation()
  const isParticipantPage = pathname.startsWith('/p/')

  useEffect(() => {
    if (isParticipantPage) {
      setAccount(null) // participants use their private link; never talk to Keycloak
      return
    }
    let off = () => {}
    manager()
      .then(async (m) => {
        const toAccount = (u: Awaited<ReturnType<typeof m.getUser>>) =>
          u && !u.expired ? { email: u.profile.email ?? '', name: u.profile.name ?? u.profile.email ?? '' } : null
        setAccount(toAccount(await m.getUser()))
        const onLoad = (u: Parameters<typeof toAccount>[0]) => setAccount(toAccount(u))
        const onUnload = () => setAccount(null)
        m.events.addUserLoaded(onLoad)
        m.events.addUserUnloaded(onUnload)
        off = () => {
          m.events.removeUserLoaded(onLoad)
          m.events.removeUserUnloaded(onUnload)
        }
      })
      .catch(() => setAccount(null))
    return () => off()
  }, [isParticipantPage])

  return <Ctx.Provider value={account}>{children}</Ctx.Provider>
}

export function RequireAuth({ children }: { children: ReactNode }) {
  const account = useAccount()
  const { pathname, search } = useLocation()
  const { t } = useI18n()
  useEffect(() => {
    if (account === null) login(pathname + search).catch(() => {})
  }, [account, pathname, search])
  if (!account) return <p className="hint">{t('connecting')}</p>
  return <>{children}</>
}
