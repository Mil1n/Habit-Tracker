// CACHE and ASSETS are injected after Vite emits the hashed scripts, styles and fonts.
self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(ASSETS)))
})
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const name of await caches.keys()) {
        if (name.startsWith('better-shell-') && name !== CACHE) await caches.delete(name)
      }
      await self.clients.claim()
    })(),
  )
})
self.addEventListener('fetch', (event) => {
  const { request } = event
  const url = new URL(request.url)
  if (request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/'))
    return
  const path = url.pathname === '/' ? '/index.html' : url.pathname
  if (!ASSETS.includes(path)) return
  event.respondWith(caches.open(CACHE).then(async (cache) => (await cache.match(path)) || fetch(request)))
})
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil(
    (async () => {
      const [tab] = await self.clients.matchAll({ type: 'window' })
      if (!tab) return self.clients.openWindow('/#today')
      await tab.focus()
      tab.postMessage('today')
    })(),
  )
})
