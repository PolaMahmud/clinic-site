// The clinic app's service worker: shows phone notifications and opens the app
// when one is tapped. It does not store pages for offline use.
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))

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
