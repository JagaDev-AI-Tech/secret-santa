import { getToken, login } from './auth'
import { errorMessage } from './i18n'

async function request<T>(method: string, url: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {}
  if (body) headers['Content-Type'] = 'application/json'
  if (!url.startsWith('/p/')) {
    const token = await getToken()
    if (token) headers.Authorization = `Bearer ${token}`
  }
  const res = await fetch('/api' + url, { method, headers, body: body ? JSON.stringify(body) : undefined })
  if (res.status === 401 && !url.startsWith('/p/')) {
    await login() // session expired: go back through Keycloak
  }
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(errorMessage(err.detail))
  }
  return res.json()
}

export type Budget = { min: number | null; max: number | null; currency: string }

export type AdminGroup = {
  myParticipantId: string | null
  id: string
  budget: Budget
  name: string
  drawn: boolean
  finished: boolean
  endDate: string | null
  canFinish: boolean
  participants: { id: string; name: string; token: string }[]
}

export type GroupSummary = Omit<AdminGroup, 'participants'> & { participantCount: number }

export type Me = {
  name: string
  group: string
  drawn: boolean
  finished: boolean
  endDate: string | null
  budget: Budget
  wishlist: string[]
  photos: string[]
  receiver: { name: string; wishlist: string[]; photos: string[] } | null
}

export const api = {
  listGroups: () => request<GroupSummary[]>('GET', '/groups'),
  createGroup: (name: string, participants: string[], end_date: string | null, budget: Budget) =>
    request<{ id: string }>('POST', '/groups', { name, participants, end_date, min_amount: budget.min, max_amount: budget.max, currency: budget.currency }),
  getGroup: (id: string) => request<AdminGroup>('GET', `/groups/${id}`),
  addParticipant: (id: string, name: string) => request<AdminGroup>('POST', `/groups/${id}/participants`, { name }),
  removeParticipant: (id: string, pid: string) => request<AdminGroup>('DELETE', `/groups/${id}/participants/${pid}`),
  draw: (id: string) => request<AdminGroup>('POST', `/groups/${id}/draw`),
  setName: (id: string, name: string) => request<AdminGroup>('PUT', `/groups/${id}/name`, { name }),
  setEndDate: (id: string, end_date: string | null) => request<AdminGroup>('PUT', `/groups/${id}/end-date`, { end_date }),
  setBudget: (id: string, b: Budget) =>
    request<AdminGroup>('PUT', `/groups/${id}/budget`, { min_amount: b.min, max_amount: b.max, currency: b.currency }),
  finish: (id: string) => request<AdminGroup>('POST', `/groups/${id}/finish`),
  setMe: (id: string, participantId: string | null) => request<AdminGroup>('PUT', `/groups/${id}/me`, { participant_id: participantId }),
  reset: (id: string) => request<AdminGroup>('POST', `/groups/${id}/reset`),
  getMe: (t: string) => request<Me>('GET', `/p/${t}`),
  config: () => fetch('/api/config').then((r) => r.json() as Promise<{ pushPublicKey: string | null }>),
  subscribePush: (t: string, sub: PushSubscriptionJSON, lang: string) =>
    request('POST', `/p/${t}/push`, { endpoint: sub.endpoint, keys: { p256dh: sub.keys?.p256dh, auth: sub.keys?.auth }, lang }),
  unsubscribePush: (t: string, endpoint: string) => request('DELETE', `/p/${t}/push`, { endpoint }),
  testPush: (t: string) => request('POST', `/p/${t}/push/test`),
  saveWishlist: (t: string, items: string[]) => request('PUT', `/p/${t}/wishlist`, { items }),
  uploadPhoto: async (t: string, photo: Blob) => {
    const res = await fetch(`/api/p/${t}/photos`, { method: 'POST', headers: { 'Content-Type': photo.type }, body: photo })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(errorMessage(err.detail))
    }
    return ((await res.json()) as { photos: string[] }).photos
  },
  deletePhoto: (t: string, id: string) => request<{ photos: string[] }>('DELETE', `/p/${t}/photos/${id}`).then((r) => r.photos),
}

export const photoUrl = (t: string, id: string) => `/api/p/${t}/photos/${id}`

export const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean)


export const toAmount = (v: string): number | null => (v.trim() === '' ? null : Number(v))
