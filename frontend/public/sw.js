// Service worker: only shows push notifications and opens the app when one is tapped.
// It caches nothing and never touches network requests.
const TEXTS = {
  es: { title: 'Amigo secreto', wishlist: 'Tu amigo secreto actualizó su lista de deseos.', test: 'Los avisos funcionan en este dispositivo.' },
  en: { title: 'Secret Santa', wishlist: 'Your secret friend updated their wish list.', test: 'Notifications work on this device.' },
}

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('push', (event) => {
  let data = {}
  try { data = event.data ? event.data.json() : {} } catch { /* ignore malformed payloads */ }
  // The app sends the language chosen in its selector; fall back to the browser's.
  const lang = data.lang === 'en' || data.lang === 'es' ? data.lang : (self.navigator.language || 'es').toLowerCase().startsWith('en') ? 'en' : 'es'
  const t = TEXTS[lang]
  // Generic text on purpose: lock screens are visible to others. No names, no list contents.
  event.waitUntil(
    self.registration.showNotification(t.title, {
      body: data.type === 'test' ? t.test : t.wishlist,
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      tag: data.type === 'test' ? 'test' : 'wishlist',
      data: { url: typeof data.url === 'string' && data.url.startsWith('/') ? data.url : '/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = new URL(event.notification.data?.url || '/', self.location.origin).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((wins) => {
      const open = wins.find((w) => w.url === target) || wins.find((w) => w.url.startsWith(self.location.origin))
      if (open) return open.focus().then((w) => (w.url === target ? w : w.navigate(target)))
      return self.clients.openWindow(target)
    }),
  )
})
