// Abre sempre a partir da cópia guardada, para funcionar sem internet,
// e vai buscar a versão mais recente em segundo plano para a próxima vez.
const CACHE = 'post-its-app'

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
  event.respondWith(caches.match(request).then((saved) => saved ?? update))
})
