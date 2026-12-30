// Com internet, abre logo a versão mais recente. Sem ela, ou se demorar,
// abre a cópia guardada e a versão nova fica para a próxima vez.
const CACHE = 'post-its-app'
const PATIENCE = 3000

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(['./', 'manifest.webmanifest', 'icon-180.png'])),
  )
  self.skipWaiting()
})

self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()))

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  const update = caches.open(CACHE).then(async (cache) => {
    const response = await fetch(request, { cache: 'no-cache' })
    if (response.ok) await cache.put(request, response.clone())
    return response
  })
  event.waitUntil(update.catch(() => {}))
  event.respondWith(request.mode === 'navigate' ? newest(request, update) : savedFirst(request, update))
})

async function savedFirst(request, update) {
  return (await caches.match(request)) ?? update
}

async function newest(request, update) {
  const late = new Promise((resolve) => setTimeout(resolve, PATIENCE))
  const response = await Promise.race([update, late]).catch(() => undefined)
  return response?.ok ? response : savedFirst(request, update)
}
