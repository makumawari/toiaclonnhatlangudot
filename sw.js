// Service worker: cho phép mở ứng dụng & đọc lại sách đã mở khi không có mạng.
// Phiên bản và danh sách file cache sẵn được build_library.py điền vào lúc build.
const VERSION = '__VERSION__'
const APP_CACHE = `app-${VERSION}`
const BOOK_CACHE = 'books-v1' // giữ qua các lần cập nhật
const PRECACHE = __PRECACHE__

self.addEventListener('install', e => {
  e.waitUntil(caches.open(APP_CACHE).then(c => c.addAll(PRECACHE)).then(() => self.skipWaiting()))
})

self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys())
      if (k.startsWith('app-') && k !== APP_CACHE) await caches.delete(k)
    await self.clients.claim()
  })())
})

const isBook = url => /\/(books|covers|data)\//.test(url.pathname)

self.addEventListener('fetch', e => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== location.origin) return

  // library.json & trang HTML: ưu tiên mạng để luôn thấy sách mới
  if (/\/(library\.json|library\.enc|vault\.json)$/.test(url.pathname) || req.mode === 'navigate') {
    e.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: 'no-cache' })
        if (res.ok) (await caches.open(APP_CACHE)).put(req.mode === 'navigate' ? stripQuery(req) : req, res.clone())
        return res
      } catch {
        return (await caches.match(req, { ignoreSearch: req.mode === 'navigate' }))
          || (await caches.match('index.html')) || Response.error()
      }
    })())
    return
  }

  // Sách & ảnh bìa: lấy từ cache nếu có (đọc offline), không thì tải rồi lưu lại
  if (isBook(url)) {
    e.respondWith((async () => {
      const cache = await caches.open(BOOK_CACHE)
      const hit = await cache.match(req)
      if (hit) return hit
      const res = await fetch(req)
      if (res.ok && res.status === 200) cache.put(req, res.clone()).catch(() => {})
      return res
    })())
    return
  }

  // Còn lại (js, css, vendor): cache trước, cập nhật nền
  e.respondWith((async () => {
    const cache = await caches.open(APP_CACHE)
    const hit = await cache.match(req)
    const net = fetch(req).then(res => { if (res.ok) cache.put(req, res.clone()); return res }).catch(() => null)
    return hit || (await net) || Response.error()
  })())
})

function stripQuery(req) {
  const u = new URL(req.url); u.search = ''
  return new Request(u.href)
}
