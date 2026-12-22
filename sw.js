// The clinic app's service worker: keeps the app's own files on the phone so it
// opens fast on a slow connection, shows phone notifications and opens the app
// when one is tapped. Patient data is never stored here: requests to the
// database always go to the network.
const CACHE = 'clinic-app-v7'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k)
  await self.clients.claim()
})()))

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  const scope = new URL(self.registration.scope)
  const fonts = url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com'
  if (url.origin !== scope.origin && !fonts) return
  if (url.origin === scope.origin && !url.pathname.startsWith(scope.pathname)) return
  // Built files never change under the same name: from the phone first.
  if (fonts || url.pathname.includes('/_next/static/') || /\.(png|svg|woff2?|webmanifest)$/.test(url.pathname)) {
    e.respondWith(caches.open(CACHE).then(async (c) => {
      const hit = await c.match(req)
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok || res.type === 'opaque') c.put(req, res.clone())
      return res
    }))
    return
  }
  // Pages: the network first (so the newest version shows), the saved copy if the network is slow or down.
  if (req.mode === 'navigate' || url.pathname.endsWith('.txt')) {
    e.respondWith((async () => {
      const c = await caches.open(CACHE)
      try {
        const res = await Promise.race([
          fetch(req),
          new Promise((_, no) => setTimeout(() => no(new Error('slow')), 6000)),
        ])
        if (res.ok) c.put(req, res.clone())
        return res
      } catch {
        const hit = await c.match(req, { ignoreSearch: true })
        if (hit) return hit
        return fetch(req)
      }
    })())
  }
})

self.addEventListener('push', (e) => {
  let m = {}
  try { m = e.data ? e.data.json() : {} } catch { m = { body: e.data ? e.data.text() : '' } }
  const base = self.registration.scope
  e.waitUntil(self.registration.showNotification(m.title || 'Clinic', {
    body: m.body || '',
    tag: m.tag,
    icon: base + 'icon-192.png',
    badge: base + 'badge-72.png',
    data: { url: typeof m.url === 'string' && m.url.startsWith(base) ? m.url : base },
  }))
})

self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = (e.notification.data && e.notification.data.url) || self.registration.scope
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const w of wins) {
      if (w.url.startsWith(self.registration.scope) && 'focus' in w) {
        await w.focus()
        if ('navigate' in w) await w.navigate(url).catch(() => {})
        return
      }
    }
    await self.clients.openWindow(url)
  })())
})
