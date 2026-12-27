// LokiOS service worker v2: safe deploy updates (never traps users on stale JS chunks).
// - /_next/static/*: network-first fallback to cache (prevents ChunkLoadError after deploys)
// - page navigations: network-first, fall back to cached copy when offline
// - other same-origin GETs (icons/manifest): stale-while-revalidate

const VERSION = new URL(self.location.href).searchParams.get('v') || 'v2'
const STATIC = `lokios-v2-static-${VERSION}`
const PAGES = `lokios-v2-pages-${VERSION}`
const ASSETS = `lokios-v2-assets-${VERSION}`

self.addEventListener('install', () => {
  self.skipWaiting()
})

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keep = new Set([STATIC, PAGES, ASSETS])
    for (const key of await caches.keys()) {
      if (!keep.has(key)) await caches.delete(key)
    }
    await self.clients.claim()
  })())
})

self.addEventListener('fetch', (event) => {
  const req = event.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin) return
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/auth/')) return

  if (url.pathname.startsWith('/_next/static/')) {
    event.respondWith(networkFirstStatic(req, STATIC))
  } else if (req.mode === 'navigate') {
    event.respondWith(networkFirstPage(req, PAGES))
  } else if (!url.pathname.startsWith('/_next/')) {
    event.respondWith(staleWhileRevalidate(req, ASSETS))
  }
})

async function networkFirstStatic(req, name) {
  try {
    const res = await fetch(req)
    if (res.ok) {
      const cache = await caches.open(name)
      cache.put(req, res.clone())
    }
    return res
  } catch {
    return (await caches.match(req)) || Response.error()
  }
}

async function networkFirstPage(req, name) {
  try {
    const res = await fetch(req, { cache: 'no-store' })
    if (res.ok) {
      const cache = await caches.open(name)
      cache.put(req, res.clone())
    }
    return res
  } catch {
    return (await caches.match(req)) || (await caches.match('/budget')) || Response.error()
  }
}

async function staleWhileRevalidate(req, name) {
  const cache = await caches.open(name)
  const cached = await cache.match(req)
  const network = fetch(req).then((res) => {
    if (res.ok) cache.put(req, res.clone())
    return res
  }).catch(() => cached)
  return cached || network
}

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  event.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
    const existing = all.find((c) => 'focus' in c)
    if (existing) { await existing.navigate('/budget').catch(() => {}); return existing.focus() }
    return self.clients.openWindow('/budget')
  })())
})
