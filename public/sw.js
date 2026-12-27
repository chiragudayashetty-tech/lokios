// LokiOS service worker v3: zero stale-app traps on iPhone PWA.
// - Never intercepts /_next/* (let Vercel CDN serve immutable hashed chunks directly)
// - Never serves stale HTML across deploys (network-only with offline fallback)
// - Caches icons/manifest for instant launch
// - Purges all old caches on activate and notifies open windows to refresh

const VERSION = new URL(self.location.href).searchParams.get('v') || 'v3'
const ASSETS = `lokios-v3-assets-${VERSION}`
const PAGES = `lokios-v3-pages-${VERSION}`

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([ASSETS, PAGES])
    for (const key of await caches.keys()) {
      if (!keep.has(key)) await caches.delete(key)
    }
    await self.clients.claim()
    const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    for (const client of clients) {
      client.postMessage({ type: 'LOKIOS_SW_UPDATED', version: VERSION })
    }
  })())
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/') || url.pathname.startsWith('/_next/')) return

  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => {
          if (res.ok) {
            const copy = res.clone()
            caches.open(PAGES).then((c) => c.put(req, copy)).catch(() => {})
          }
          return res
        })
        .catch(async () => (await caches.match(req)) || (await caches.match('/budget')) || Response.error())
    )
    return
  }

  // Icons / manifest only
  if (url.pathname.startsWith('/icons/') || url.pathname === '/manifest.json') {
    event.respondWith(
      caches.open(ASSETS).then(async (cache) => {
        const cached = await cache.match(req)
        const net = fetch(req).then((res) => {
          if (res.ok) cache.put(req, res.clone())
          return res
        }).catch(() => cached)
        return cached || net
      })
    )
  }
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const existing = all.find((c) => 'focus' in c)
    if (existing) {
      await existing.navigate('/budget').catch(() => {})
      return existing.focus()
    }
    return self.clients.openWindow('/budget')
  })())
})
