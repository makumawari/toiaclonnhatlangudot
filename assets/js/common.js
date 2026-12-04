// Dùng chung cho kệ sách và trình đọc
export const $ = (s, el = document) => el.querySelector(s)
export const $$ = (s, el = document) => [...el.querySelectorAll(s)]

export const h = (tag, attrs = {}, ...children) => {
  const el = document.createElement(tag)
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue
    if (k === 'class') el.className = v
    else if (k === 'html') el.innerHTML = v
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v)
    else el.setAttribute(k, v === true ? '' : v)
  }
  for (const c of children.flat()) if (c != null && c !== false)
    el.append(c instanceof Node ? c : document.createTextNode(c))
  return el
}

/* ---------------- Icons (Lucide-style, MIT) ---------------- */
const P = {
  book: '<path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  coffee: '<path d="M17 8h1a4 4 0 1 1 0 8h-1"/><path d="M3 8h14v9a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4Z"/><path d="M6 2v2M10 2v2M14 2v2"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
  back: '<path d="m15 18-6-6 6-6"/>',
  left: '<path d="m15 18-6-6 6-6"/>',
  right: '<path d="m9 18 6-6-6-6"/>',
  menu: '<path d="M3 6h18M3 12h18M3 18h12"/>',
  type: '<path d="M4 7V4h16v3M9 20h6M12 4v16"/>',
  expand: '<path d="M8 3H5a2 2 0 0 0-2 2v3M21 8V5a2 2 0 0 0-2-2h-3M3 16v3a2 2 0 0 0 2 2h3M16 21h3a2 2 0 0 0 2-2v-3"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  install: '<rect x="5" y="2" width="14" height="20" rx="2"/><path d="M12 18h.01"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
}
export const icon = name =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || ''}</svg>`

/* ---------------- Storage ---------------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v) } catch { return d } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} },
  del(k) { try { localStorage.removeItem(k) } catch {} },
}
export const storage = LS

export const DEFAULT_SETTINGS = {
  theme: 'auto',       // auto | light | sepia | dark
  fontSize: 100,       // %
  spacing: 1.6,
  font: 'serif',       // serif | sans | original
  flow: 'paginated',   // paginated | scrolled
  view: 'grid',        // grid | list (kệ sách)
}
export const getSettings = () => ({ ...DEFAULT_SETTINGS, ...LS.get('lib:settings', {}) })
export const saveSettings = patch => {
  const s = { ...getSettings(), ...patch }
  LS.set('lib:settings', s)
  return s
}

// Tiến độ đọc: { [bookId]: { cfi, fraction, label, updated, title } }
export const getAllProgress = () => LS.get('lib:progress', {})
export const getProgress = id => getAllProgress()[id]
export const saveProgress = (id, data) => {
  const all = getAllProgress()
  all[id] = { ...all[id], ...data, updated: Date.now() }
  LS.set('lib:progress', all)
}
export const clearProgress = id => {
  const all = getAllProgress()
  delete all[id]
  LS.set('lib:progress', all)
}

/* ---------------- Theme ---------------- */
const mq = matchMedia('(prefers-color-scheme: dark)')
export const resolvedTheme = (t = getSettings().theme) =>
  t === 'auto' ? (mq.matches ? 'dark' : 'light') : t
export const applyTheme = (t = getSettings().theme) => {
  const theme = resolvedTheme(t)
  document.documentElement.dataset.theme = theme
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.content = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() || '#f7f4ee'
  document.dispatchEvent(new CustomEvent('themechange', { detail: theme }))
  return theme
}
mq.addEventListener?.('change', () => { if (getSettings().theme === 'auto') applyTheme() })

/* ---------------- IndexedDB: sách mở từ máy ---------------- */
const DB_NAME = 'thu-vien', STORE = 'local-books'
const openDB = () => new Promise((resolve, reject) => {
  const req = indexedDB.open(DB_NAME, 1)
  req.onupgradeneeded = () => req.result.createObjectStore(STORE, { keyPath: 'id' })
  req.onsuccess = () => resolve(req.result)
  req.onerror = () => reject(req.error)
})
const tx = async (mode, fn) => {
  const db = await openDB()
  return new Promise((resolve, reject) => {
    const t = db.transaction(STORE, mode)
    const r = fn(t.objectStore(STORE))
    t.oncomplete = () => resolve(r?.result)
    t.onerror = () => reject(t.error)
  })
}
export const localBooks = {
  all: () => tx('readonly', s => s.getAll()).then(x => x || []),
  get: id => tx('readonly', s => s.get(id)),
  put: rec => tx('readwrite', s => s.put(rec)),
  delete: id => tx('readwrite', s => s.delete(id)),
}

/* ---------------- Formats ---------------- */
export const FORMAT_LABEL = {
  epub: 'EPUB', mobi: 'MOBI', azw: 'AZW', azw3: 'AZW3', fb2: 'FB2', cbz: 'CBZ',
  pdf: 'PDF', md: 'MD', txt: 'TXT',
}
export const FORMAT_GROUP = {
  epub: 'EPUB', mobi: 'Kindle', azw: 'Kindle', azw3: 'Kindle',
  fb2: 'Khác', cbz: 'Truyện tranh', pdf: 'PDF', md: 'Markdown', txt: 'Văn bản',
}
export const formatFromName = name => {
  const n = name.toLowerCase()
  const map = [
    ['.epub', 'epub'], ['.mobi', 'mobi'], ['.prc', 'mobi'], ['.azw3', 'azw3'], ['.kf8', 'azw3'],
    ['.azw', 'azw'], ['.fb2.zip', 'fb2'], ['.fbz', 'fb2'], ['.fb2', 'fb2'], ['.cbz', 'cbz'],
    ['.pdf', 'pdf'], ['.markdown', 'md'], ['.md', 'md'], ['.txt', 'txt'],
  ]
  return map.find(([e]) => n.endsWith(e))?.[1] ?? null
}
export const ACCEPT = '.epub,.mobi,.prc,.azw,.azw3,.kf8,.fb2,.fbz,.cbz,.pdf,.md,.markdown,.txt'
export const isTextFormat = f => f === 'md' || f === 'txt'

export const formatSize = b => b < 1024 ? `${b} B`
  : b < 1048576 ? `${(b / 1024).toFixed(0)} KB`
  : `${(b / 1048576).toFixed(1)} MB`

export const timeAgo = t => {
  const s = (Date.now() - t) / 1000
  if (s < 60) return 'vừa xong'
  if (s < 3600) return `${Math.floor(s / 60)} phút trước`
  if (s < 86400) return `${Math.floor(s / 3600)} giờ trước`
  if (s < 86400 * 30) return `${Math.floor(s / 86400)} ngày trước`
  return new Date(t).toLocaleDateString('vi-VN')
}

// Màu bìa tự sinh, ổn định theo tên sách
const PALETTE = [
  ['#7a2e1f', '#b4532a'], ['#1f3a5f', '#3a6ea5'], ['#2f4a3a', '#4f7a5c'], ['#4a2f5c', '#7a4f99'],
  ['#5c4a1f', '#a5843a'], ['#1f4a4a', '#3a8585'], ['#3b3b3b', '#6b6b6b'], ['#5f1f3a', '#a53a6e'],
]
export const hashStr = s => { let x = 2166136261; for (const c of s) x = Math.imul(x ^ c.codePointAt(0), 16777619); return x >>> 0 }
export const genCoverStyle = s => {
  const [a, b] = PALETTE[hashStr(s) % PALETTE.length]
  return `background: linear-gradient(155deg, ${b}, ${a} 70%)`
}

export const toast = (msg, ms = 2600) => {
  document.querySelector('.toast')?.remove()
  const t = h('div', { class: 'toast', role: 'status' }, msg)
  document.body.append(t)
  setTimeout(() => t.remove(), ms)
}

/* ---------------- Library data ---------------- */
let libPromise
const EMPTY = { title: 'Thư viện', books: [] }
const fetchOrCache = async url => {
  try {
    const r = await fetch(url, { cache: 'no-cache' })
    if (!r.ok) throw new Error(r.status)
    return r
  } catch (e) {
    const r = await caches?.match?.(url)
    if (r) return r
    throw e
  }
}
// Thư viện mã hoá: cần ensureUnlocked() (vault.js) trước khi gọi
export const loadLibrary = () => libPromise ??= (async () => {
  const { getVault, decrypt } = await import('./vault.js')
  try {
    if (await getVault()) {
      const buf = await (await fetchOrCache('library.enc')).arrayBuffer()
      return JSON.parse(new TextDecoder().decode(await decrypt(buf)))
    }
    return await (await fetchOrCache('library.json')).json()
  } catch (e) {
    console.warn('library', e)
    return EMPTY
  }
})()

/** Tải file sách / ảnh bìa (tự giải mã nếu thư viện có mã hoá). */
export async function fetchBookData(url, encrypted, onProgress) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  let blob
  const total = +res.headers.get('content-length') || 0
  if (res.body && total && onProgress) {
    const reader = res.body.getReader(); const chunks = []; let got = 0
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      chunks.push(value); got += value.length; onProgress(got, total)
    }
    blob = new Blob(chunks)
  } else blob = await res.blob()
  if (!encrypted) return blob
  const { decrypt } = await import('./vault.js')
  return new Blob([await decrypt(await blob.arrayBuffer())])
}

/* ---------------- Service worker ---------------- */
export const registerSW = () => {
  if (!('serviceWorker' in navigator) || location.protocol === 'file:') return
  navigator.serviceWorker.register('sw.js').catch(e => console.warn('SW', e))
}

applyTheme()
