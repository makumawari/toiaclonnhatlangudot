import {
  $, h, icon, getSettings, saveSettings, applyTheme, resolvedTheme, getAllProgress, clearProgress,
  localBooks, FORMAT_LABEL, FORMAT_GROUP, formatFromName, ACCEPT, isTextFormat, formatSize, timeAgo,
  genCoverStyle, toast, loadLibrary, registerSW, storage, fetchBookData,
} from './common.js'
import { ensureUnlocked, forget } from './vault.js'

$('#brand-mark').innerHTML = icon('book')
$('#search-icon').innerHTML = icon('search')
$('#open-icon').innerHTML = icon('upload')
$('#install-btn').innerHTML = icon('install')

const state = {
  q: '',
  format: 'all',
  category: storage.get('lib:category', ''),
  sort: storage.get('lib:sort', 'added'),
  view: getSettings().view,
  books: [],
  local: [],
}

/* ---------------- Theme button ---------------- */
const THEMES = ['light', 'sepia', 'dark']
const THEME_ICON = { light: 'sun', sepia: 'coffee', dark: 'moon' }
const THEME_NAME = { light: 'Sáng', sepia: 'Giấy cũ', dark: 'Tối' }
const paintThemeBtn = () => {
  const t = resolvedTheme()
  $('#theme-btn').innerHTML = icon(THEME_ICON[t])
  $('#theme-btn').title = `Giao diện: ${THEME_NAME[t]} (bấm để đổi)`
}
$('#theme-btn').addEventListener('click', () => {
  const next = THEMES[(THEMES.indexOf(resolvedTheme()) + 1) % THEMES.length]
  saveSettings({ theme: next }); applyTheme(next); paintThemeBtn()
})
paintThemeBtn()

/* ---------------- View toggle ---------------- */
const paintViewBtn = () => {
  $('#view-btn').innerHTML = icon(state.view === 'grid' ? 'list' : 'grid')
  for (const g of [$('#books'), $('#local')]) g.classList.toggle('list', state.view === 'list')
}
$('#view-btn').addEventListener('click', () => {
  state.view = state.view === 'grid' ? 'list' : 'grid'
  saveSettings({ view: state.view }); paintViewBtn()
})
paintViewBtn()

/* ---------------- Card ---------------- */
const authorsOf = b => (b.authors || []).join(', ')
const norm = s => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')

const coverEl = (b, progress) => {
  const badge = h('span', { class: 'badge' }, FORMAT_LABEL[b.format] || b.format)
  const bar = progress?.fraction > 0
    ? h('div', { class: 'progress-bar' }, h('i', { style: `width:${Math.round(progress.fraction * 100)}%` }))
    : null
  const src = b.coverUrl || b.cover
  if (src) {
    const img = h('img', { src, alt: '', loading: 'lazy', decoding: 'async' })
    const wrap = h('div', { class: 'cover' }, img, badge, bar)
    img.addEventListener('error', () => wrap.replaceWith(genCover(b, progress)))
    return wrap
  }
  return genCover(b, progress)
}
const genCover = (b, progress) => h('div', { class: 'cover gen', style: genCoverStyle(b.title + authorsOf(b)) },
  h('div', {}, h('div', { class: 't' }, b.title), h('div', { class: 'rule' })),
  h('div', { class: 'a' }, authorsOf(b) || (b.category || '')),
  h('span', { class: 'badge' }, FORMAT_LABEL[b.format] || b.format),
  progress?.fraction > 0 ? h('div', { class: 'progress-bar' }, h('i', { style: `width:${Math.round(progress.fraction * 100)}%` })) : null,
)

const card = (b, { progress, href, sub, onRemove } = {}) => {
  const a = h('a', { class: 'card', href, title: [b.title, authorsOf(b)].filter(Boolean).join(' — ') },
    coverEl(b, progress),
    h('div', { class: 'meta' },
      h('div', { class: 'title' }, b.title),
      h('div', { class: 'author' }, authorsOf(b) || ' '),
      sub ? h('div', { class: 'sub' }, sub) : null,
    ),
  )
  if (onRemove) {
    const btn = h('button', { class: 'remove', title: 'Xoá khỏi thiết bị', html: icon('x') })
    btn.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); onRemove() })
    a.append(btn)
  }
  return a
}

/* ---------------- Render ---------------- */
const subFor = (b, p) => {
  if (state.view !== 'list') return p?.fraction > 0 ? `Đã đọc ${Math.round(p.fraction * 100)}%` : null
  return [FORMAT_LABEL[b.format], formatSize(b.size), b.category, p?.fraction > 0 ? `${Math.round(p.fraction * 100)}%` : '']
    .filter(Boolean).join(' · ')
}

const render = () => {
  const progress = getAllProgress()
  const q = norm(state.q)
  let list = state.books.filter(b =>
    (state.format === 'all' || FORMAT_GROUP[b.format] === state.format) &&
    (!state.category || b.category === state.category) &&
    (!q || norm([b.title, authorsOf(b), b.category, b.path, (b.tags || []).join(' ')].join(' ')).includes(q)))

  const by = {
    added: (a, b) => (b.added || '').localeCompare(a.added || ''),
    title: (a, b) => a.title.localeCompare(b.title, 'vi'),
    author: (a, b) => authorsOf(a).localeCompare(authorsOf(b), 'vi') || a.title.localeCompare(b.title, 'vi'),
    size: (a, b) => b.size - a.size,
    recent: (a, b) => (progress[b.id]?.updated || 0) - (progress[a.id]?.updated || 0),
  }[state.sort]
  list = [...list].sort(by)

  const grid = $('#books')
  grid.replaceChildren(...list.map(b => card(b, {
    progress: progress[b.id], href: `reader.html?id=${encodeURIComponent(b.id)}`, sub: subFor(b, progress[b.id]),
  })))
  $('#all-count').textContent = `${list.length}${list.length !== state.books.length ? ' / ' + state.books.length : ''} cuốn`
  $('#all-title').textContent = state.category || 'Tất cả'

  if (!state.books.length) {
    grid.replaceChildren(h('div', { class: 'empty', style: 'grid-column: 1 / -1' },
      h('h3', {}, 'Kệ sách đang trống'),
      h('p', { html: 'Thêm file vào thư mục <code>books/</code> trong repo rồi push lên GitHub,<br>hoặc bấm <b>Mở file</b> để đọc sách ngay trên máy này.' })))
  } else if (!list.length) {
    grid.replaceChildren(h('div', { class: 'empty', style: 'grid-column: 1 / -1' },
      h('h3', {}, 'Không tìm thấy'), h('p', {}, 'Thử từ khoá khác hoặc bỏ bớt bộ lọc.')))
  }

  // Đọc tiếp
  const all = new Map([...state.books, ...state.local].map(b => [b.id, b]))
  const recent = Object.entries(progress)
    .filter(([id, p]) => all.has(id) && p.fraction > 0.001 && p.fraction < 0.995)
    .sort((a, b) => b[1].updated - a[1].updated).slice(0, 12)
  $('#continue-shelf').hidden = !recent.length || !!state.q
  $('#continue').replaceChildren(...recent.map(([id, p]) => {
    const b = all.get(id)
    return card(b, {
      progress: p, href: b.local ? `reader.html?local=${encodeURIComponent(id)}` : `reader.html?id=${encodeURIComponent(id)}`,
      sub: `${Math.round(p.fraction * 100)}% · ${timeAgo(p.updated)}`,
    })
  }))

  // Trên thiết bị
  const localList = state.local.filter(b => !q || norm(b.title + authorsOf(b)).includes(q))
  $('#local-shelf').hidden = !state.local.length
  $('#local-count').textContent = `${state.local.length} cuốn`
  $('#local').replaceChildren(...localList.map(b => card(b, {
    progress: progress[b.id], href: `reader.html?local=${encodeURIComponent(b.id)}`,
    sub: subFor(b, progress[b.id]),
    onRemove: async () => {
      if (!confirm(`Xoá “${b.title}” khỏi thiết bị này?`)) return
      await localBooks.delete(b.id); clearProgress(b.id)
      await loadLocal(); render()
    },
  })))
}

const renderFilters = () => {
  const counts = {}
  for (const b of state.books) counts[FORMAT_GROUP[b.format]] = (counts[FORMAT_GROUP[b.format]] || 0) + 1
  const groups = Object.keys(counts)
  const chips = $('#chips')
  if (groups.length < 2) { chips.replaceChildren(); return }
  const mk = (val, label, n) => {
    const c = h('button', { class: 'chip', 'aria-pressed': String(state.format === val) }, label, n != null ? h('span', { class: 'n' }, n) : null)
    c.addEventListener('click', () => { state.format = val; renderFilters(); render() })
    return c
  }
  chips.replaceChildren(mk('all', 'Tất cả', state.books.length), ...groups.sort().map(g => mk(g, g, counts[g])))

  const cats = [...new Set(state.books.map(b => b.category).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'vi'))
  const sel = $('#category')
  sel.hidden = !cats.length
  sel.replaceChildren(h('option', { value: '' }, 'Mọi thư mục'), ...cats.map(c => h('option', { value: c }, c)))
  if (!cats.includes(state.category)) state.category = ''
  sel.value = state.category
}

/* ---------------- Events ---------------- */
let qTimer
$('#q').addEventListener('input', e => { clearTimeout(qTimer); qTimer = setTimeout(() => { state.q = e.target.value; render() }, 120) })
document.addEventListener('keydown', e => {
  if (e.key === '/' && document.activeElement !== $('#q')) { e.preventDefault(); $('#q').focus() }
  if (e.key === 'Escape' && document.activeElement === $('#q')) { $('#q').value = ''; state.q = ''; render() }
})
$('#sort').value = state.sort
$('#sort').addEventListener('change', e => { state.sort = e.target.value; storage.set('lib:sort', state.sort); render() })
$('#category').addEventListener('change', e => { state.category = e.target.value; storage.set('lib:category', state.category); render() })

/* ---------------- Mở file từ máy ---------------- */
$('#file-input').accept = ACCEPT
$('#open-btn').addEventListener('click', () => $('#file-input').click())
$('#file-input').addEventListener('change', async e => {
  const files = [...e.target.files]; e.target.value = ''
  await addLocalFiles(files)
})

const fmtLang = x => !x ? '' : typeof x === 'string' ? x : Object.values(x)[0] ?? ''
const fmtAuthor = a => !a ? [] : Array.isArray(a) ? a.flatMap(fmtAuthor) : [typeof a === 'string' ? a : fmtLang(a.name)].filter(Boolean)

async function readMeta(file, format) {
  if (isTextFormat(format)) {
    const text = await file.slice(0, 20000).text()
    const fm = text.match(/^---\s*\n([\s\S]*?)\n---/)
    const title = fm?.[1].match(/^title:\s*(.+)$/m)?.[1].replace(/^["']|["']$/g, '')
      || (format === 'md' && text.match(/^#\s+(.+)$/m)?.[1]) || null
    const author = fm?.[1].match(/^author:\s*(.+)$/m)?.[1].replace(/^["']|["']$/g, '')
    return { title, authors: author ? [author] : [], cover: null }
  }
  const { makeBook } = await import('../../vendor/foliate-js/view.js')
  const book = await makeBook(file)
  const cover = await Promise.resolve(book.getCover?.()).catch(() => null)
  return { title: fmtLang(book.metadata?.title) || null, authors: fmtAuthor(book.metadata?.author), cover: cover || null }
}

async function addLocalFiles(files) {
  let added = 0, lastId
  for (const file of files) {
    const format = formatFromName(file.name)
    if (!format) { toast(`Không hỗ trợ định dạng: ${file.name}`); continue }
    try {
      const meta = await readMeta(file, format)
      const id = 'local-' + (crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2))
      await localBooks.put({
        id, local: true, name: file.name, format, size: file.size, added: new Date().toISOString(),
        title: meta.title || file.name.replace(/\.[^.]+$/, ''), authors: meta.authors, coverBlob: meta.cover,
        blob: file,
      })
      added++; lastId = id
    } catch (err) {
      console.error(err)
      toast(`Không mở được “${file.name}” – file lỗi hoặc có DRM.`, 4000)
    }
  }
  if (added === 1 && files.length === 1) { location.href = `reader.html?local=${encodeURIComponent(lastId)}`; return }
  if (added) { toast(`Đã thêm ${added} cuốn vào thiết bị này`); await loadLocal(); render() }
}

// Kéo thả
let dragDepth = 0
addEventListener('dragenter', e => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; $('#drop-hint').hidden = false } })
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#drop-hint').hidden = true } })
addEventListener('dragover', e => e.preventDefault())
addEventListener('drop', e => {
  e.preventDefault(); dragDepth = 0; $('#drop-hint').hidden = true
  const files = [...(e.dataTransfer?.files || [])]
  if (files.length) addLocalFiles(files)
})

/* ---------------- Cài PWA ---------------- */
let deferredPrompt
addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; $('#install-btn').hidden = false })
$('#install-btn').addEventListener('click', async () => {
  if (!deferredPrompt) return
  deferredPrompt.prompt(); await deferredPrompt.userChoice
  deferredPrompt = null; $('#install-btn').hidden = true
})

/* ---------------- Load ---------------- */
async function loadLocal() {
  try {
    const recs = await localBooks.all()
    for (const b of state.local) if (b.coverUrl) URL.revokeObjectURL(b.coverUrl)
    state.local = recs.map(r => ({
      id: r.id, local: true, title: r.title, authors: r.authors || [], format: r.format, size: r.size,
      coverUrl: r.coverBlob ? URL.createObjectURL(r.coverBlob) : null,
    })).sort((a, b) => b.id.localeCompare(a.id))
  } catch (e) { console.warn('IndexedDB', e); state.local = [] }
}

registerSW()
const encrypted = await ensureUnlocked()
if (encrypted) {
  const btn = $('#lock-btn')
  btn.innerHTML = icon('lock'); btn.hidden = false
  btn.addEventListener('click', () => {
    if (!confirm('Khoá thư viện và quên mật khẩu trên thiết bị này?')) return
    forget(); location.reload()
  })
}
const lib = await loadLibrary()
document.title = lib.title || 'Thư viện'
$('#lib-title').textContent = lib.title || 'Thư viện'
$('#lib-subtitle').textContent = lib.subtitle || ''
if (lib.generated) $('#gen-info').textContent = `Cập nhật ${new Date(lib.generated).toLocaleString('vi-VN')}`
state.books = lib.books || []
if (encrypted) for (const b of state.books) if (b.cover) { b.encCover = b.cover; b.cover = null }
await loadLocal()
renderFilters()
render()
addEventListener('pageshow', e => { if (e.persisted) render() })

// Ảnh bìa đã mã hoá: giải mã dần rồi vẽ lại
if (encrypted) {
  const todo = state.books.filter(b => b.encCover)
  let i = 0
  const worker = async () => {
    while (i < todo.length) {
      const b = todo[i++]
      try { b.coverUrl = URL.createObjectURL(await fetchBookData(b.encCover, true)) } catch (e) { console.warn(e) }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()])
  render()
}
