import {
  $, $$, h, icon, getSettings, saveSettings, applyTheme, resolvedTheme, getProgress, saveProgress,
  localBooks, FORMAT_LABEL, formatFromName, isTextFormat, formatSize, loadLibrary, registerSW,
  fetchBookData,
} from './common.js'
import { ensureUnlocked } from './vault.js'

/* ---------------- Icons ---------------- */
$('#back-btn').innerHTML = icon('back')
$('#toc-btn').innerHTML = icon('menu')
$('#fs-btn').innerHTML = icon('expand')
$('#dl-btn').innerHTML = icon('download')
$('#settings-btn').innerHTML = icon('type')
$('#prev-btn').innerHTML = icon('left')
$('#next-btn').innerHTML = icon('right')
if (!document.documentElement.requestFullscreen) $('#fs-btn').hidden = true

let settings = getSettings()
const params = new URLSearchParams(location.search)
let bookId, book, view, docMode = false, fileUrl

/* ---------------- Overlay ---------------- */
const loaderStatus = (text, frac) => {
  $('#loader-status').textContent = text || ' '
  const bar = $('#loader-bar')
  if (frac == null) bar.classList.add('indeterminate')
  else { bar.classList.remove('indeterminate'); bar.firstElementChild.style.width = `${Math.round(frac * 100)}%` }
}
const hideOverlay = () => $('#overlay').hidden = true
const showError = (title, msg, extra = []) => {
  $('#overlay').hidden = false
  $('#overlay').replaceChildren(h('div', { class: 'error-box' },
    h('h2', {}, title), h('p', { html: msg }),
    h('div', { class: 'actions' }, h('a', { class: 'btn primary', href: './' }, 'Về kệ sách'), ...extra)))
}

/* ---------------- Tải file ---------------- */
const encodePath = p => p.split('/').map(encodeURIComponent).join('/')

async function fetchWithProgress(url, size) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const total = +res.headers.get('content-length') || size || 0
  if (!res.body || !total) return res.blob()
  const reader = res.body.getReader()
  const chunks = []; let got = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    chunks.push(value); got += value.length
    loaderStatus(`${formatSize(got)} / ${formatSize(total)}`, Math.min(1, got / total))
  }
  return new Blob(chunks)
}

async function resolveSource() {
  if (params.get('local')) {
    bookId = params.get('local')
    const rec = await localBooks.get(bookId)
    if (!rec) throw Object.assign(new Error('notfound'), { userMsg: 'Không tìm thấy sách này trên thiết bị. Có thể bạn đã xoá dữ liệu trình duyệt.' })
    book = { id: rec.id, title: rec.title, authors: rec.authors || [], format: rec.format, size: rec.size, local: true }
    const file = rec.blob instanceof File ? rec.blob : new File([rec.blob], rec.name)
    fileUrl = URL.createObjectURL(file)
    if (rec.coverBlob) book.coverUrl = URL.createObjectURL(rec.coverBlob)
    showMeta()
    return file
  }
  if (params.get('id')) {
    bookId = params.get('id')
    await ensureUnlocked()
    const lib = await loadLibrary()
    book = lib.books.find(b => b.id === bookId)
    if (!book) throw Object.assign(new Error('notfound'), { userMsg: 'Không tìm thấy sách này trong thư viện. Có thể file đã bị đổi tên hoặc xoá.' })
  } else if (params.get('url')) {
    const url = params.get('url')
    bookId = 'url:' + url
    const name = decodeURIComponent(url.split('/').pop().split('?')[0])
    book = { id: bookId, title: name, authors: [], format: formatFromName(name), path: url, external: true }
  } else {
    location.replace('./'); throw new Error('no book')
  }
  if (book.enc) {
    // sách mã hoá: tải bản mã hoá, giải mã trong trình duyệt
    const encCover = book.cover; book.cover = null
    fileUrl = ''
    showMeta()
    const blob = await fetchBookData(`${book.path}?v=${book.v}`, true,
      (got, total) => loaderStatus(`${formatSize(got)} / ${formatSize(total)}`, Math.min(1, got / total)))
    loaderStatus('Đang giải mã…')
    const file = new File([blob], book.name || 'book')
    fileUrl = URL.createObjectURL(file)
    showMeta()
    if (encCover) fetchBookData(encCover, true).then(b => {
      $('#d-cover').src = URL.createObjectURL(b); $('#d-cover').hidden = false
    }).catch(() => {})
    return file
  }
  fileUrl = book.external ? book.path : encodePath(book.path)
  showMeta()
  const blob = await fetchWithProgress(book.v ? `${fileUrl}?v=${book.v}` : fileUrl, book.size)
  return new File([blob], book.path.split('/').pop(), { type: blob.type })
}

function showMeta() {
  const authors = (book.authors || []).join(', ')
  document.title = book.title
  $('#loader-title').textContent = book.title
  $('#r-title').textContent = book.title
  $('#r-author').textContent = authors
  $('#d-title').textContent = book.title
  $('#d-author').textContent = authors
  const cover = book.coverUrl || book.cover
  if (cover) { $('#d-cover').src = cover; $('#d-cover').hidden = false }
  $('#dl-btn').href = fileUrl
  $('#dl-btn').download = book.enc ? (book.name || '') : book.local ? '' : (book.path || '').split('/').pop()
  $('#dl-btn').hidden = !fileUrl
}

/* ---------------- UI chung ---------------- */
const isUIHidden = () => document.body.classList.contains('ui-hidden')
const setUIHidden = v => {
  document.body.classList.toggle('ui-hidden', v)
  if (v) closePanel()
}
const toggleUI = () => setUIHidden(!isUIHidden())

const openDrawer = (tab = 'toc') => {
  selectTab(tab)
  $('#drawer').classList.add('show'); $('#scrim').classList.add('show')
  closePanel()
  if (tab === 'toc') $('#toc [aria-current]')?.scrollIntoView({ block: 'center' })
  if (tab === 'search') setTimeout(() => $('#search-q').focus(), 200)
}
const closeDrawer = () => { $('#drawer').classList.remove('show'); $('#scrim').classList.remove('show') }
const selectTab = tab => {
  for (const t of $$('.tab')) t.setAttribute('aria-selected', String(t.dataset.tab === tab))
  $('#tab-toc').hidden = tab !== 'toc'; $('#tab-search').hidden = tab !== 'search'
}
for (const t of $$('.tab')) t.addEventListener('click', () => openDrawer(t.dataset.tab))
$('#toc-btn').addEventListener('click', () => openDrawer('toc'))
$('#scrim').addEventListener('click', () => { closeDrawer(); closePanel() })

const closePanel = () => { $('#panel').hidden = true; $('#settings-btn').setAttribute('aria-expanded', 'false') }
$('#settings-btn').addEventListener('click', e => {
  e.stopPropagation()
  const open = $('#panel').hidden
  $('#panel').hidden = !open
  $('#settings-btn').setAttribute('aria-expanded', String(open))
})
document.addEventListener('click', e => {
  if (!$('#panel').hidden && !e.target.closest('#panel, #settings-btn')) closePanel()
})
$('#fs-btn').addEventListener('click', toggleFullscreen)
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen?.().catch(() => {})
}

/* ---------------- Settings panel ---------------- */
const paintSettings = () => {
  const theme = resolvedTheme(settings.theme)
  for (const b of $$('.swatch')) b.setAttribute('aria-pressed', String(b.dataset.theme === theme))
  $('#fs-val').textContent = `${settings.fontSize}%`
  for (const [seg, key] of [['#spacing-seg', 'spacing'], ['#font-seg', 'font'], ['#flow-seg', 'flow']])
    for (const b of $$(`${seg} button`)) b.setAttribute('aria-pressed', String(String(settings[key]) === b.dataset.v))
  $('#hljs-light').disabled = theme === 'dark'
  $('#hljs-dark').disabled = theme !== 'dark'
}
const update = patch => {
  settings = saveSettings(patch)
  if ('theme' in patch) applyTheme(settings.theme)
  paintSettings()
  applyStyles()
}
for (const b of $$('.swatch')) b.addEventListener('click', () => update({ theme: b.dataset.theme }))
$('#fs-dec').addEventListener('click', () => update({ fontSize: Math.max(60, settings.fontSize - 10) }))
$('#fs-inc').addEventListener('click', () => update({ fontSize: Math.min(250, settings.fontSize + 10) }))
for (const b of $$('#spacing-seg button')) b.addEventListener('click', () => update({ spacing: +b.dataset.v }))
for (const b of $$('#font-seg button')) b.addEventListener('click', () => update({ font: b.dataset.v }))
for (const b of $$('#flow-seg button')) b.addEventListener('click', () => update({ flow: b.dataset.v }))
paintSettings()

const FONTS = {
  serif: '"Iowan Old Style", "Palatino Linotype", Palatino, "Book Antiqua", Georgia, "Noto Serif", "Times New Roman", serif',
  sans: 'system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", "Helvetica Neue", Arial, sans-serif',
}

function applyStyles() {
  if (docMode) return applyDocStyles()
  if (!view?.renderer) return
  const cs = getComputedStyle(document.documentElement)
  const fg = cs.getPropertyValue('--reader-fg').trim()
  const link = cs.getPropertyValue('--reader-link').trim()
  const font = FONTS[settings.font]
  const css = `
    @namespace epub "http://www.idpf.org/2007/ops";
    html { color-scheme: ${resolvedTheme() === 'dark' ? 'dark' : 'light'}; font-size: ${settings.fontSize}% !important; }
    html, body { background: transparent !important; color: ${fg} !important; }
    body * { color: inherit; }
    a:any-link { color: ${link} !important; }
    p, li, blockquote, dd, div {
      line-height: ${settings.spacing} !important;
      -webkit-hyphens: auto; hyphens: auto;
      widows: 2; orphans: 2;
    }
    ${font ? `body, p, li, blockquote, dd, div, span, h1, h2, h3, h4, h5, h6, a, em, i, b, strong, td, th { font-family: ${font} !important; }` : ''}
    pre { white-space: pre-wrap !important; }
    img, svg, image { max-width: 100%; }
    aside[epub|type~="footnote"], aside[epub|type~="endnote"], aside[epub|type~="rearnote"] { display: none; }
  `
  view.renderer.setStyles?.(css)
  if (!view.isFixedLayout) {
    view.renderer.setAttribute('flow', settings.flow)
    view.renderer.setAttribute('gap', '6%')
    view.renderer.setAttribute('max-inline-size', '760px')
    view.renderer.setAttribute('max-column-count', '2')
  }
  document.body.classList.toggle('scrolled', settings.flow === 'scrolled')
  $('#viewer').style.background = 'var(--reader-bg)'
}

/* ---------------- Progress UI ---------------- */
const slider = $('#slider')
let sliderDragging = false
slider.addEventListener('pointerdown', () => sliderDragging = true)
slider.addEventListener('input', () => { $('#pct').textContent = `${Math.round(slider.value * 100)}%` })
slider.addEventListener('change', () => { sliderDragging = false; goToFraction(+slider.value) })
const setProgressUI = (fraction, label) => {
  if (!sliderDragging) slider.value = fraction
  $('#pct').textContent = `${Math.round(fraction * 100)}%`
  $('#loc').textContent = label || ' '
}
let saveTimer
const persist = data => {
  clearTimeout(saveTimer)
  saveTimer = setTimeout(() => saveProgress(bookId, { ...data, title: book.title }), 400)
}

let goToFraction = () => {}

/* ================================================================
   EBOOK (EPUB, MOBI, AZW, AZW3, FB2, CBZ, PDF) — foliate-js
   ================================================================ */
const fmtLang = x => !x ? '' : typeof x === 'string' ? x : Object.values(x)[0] ?? ''

async function openEbook(file) {
  loaderStatus('Đang giải mã sách…')
  await import('../../vendor/foliate-js/view.js')
  view = document.createElement('foliate-view')
  $('#viewer').append(view)
  try {
    await view.open(file)
  } catch (e) {
    console.error(e)
    const kindle = ['mobi', 'azw', 'azw3'].includes(book.format)
    showError('Không mở được sách',
      kindle
        ? 'File Kindle này có thể được bảo vệ bằng <b>DRM</b> (sách mua trên Amazon) nên không trình đọc web nào mở được. Chỉ đọc được file MOBI/AZW/AZW3 không có DRM.'
        : `File có thể bị lỗi hoặc định dạng không được hỗ trợ.<br><small>${String(e.message || e)}</small>`,
      [h('a', { class: 'btn', href: fileUrl, download: '' }, 'Tải file gốc')])
    return
  }
  const b = view.book
  if (b.metadata) {
    const t = fmtLang(b.metadata.title)
    if (t && (book.local || !book.title || book.title === book.path?.split('/').pop())) book.title = t
    showMeta()
  }
  if (!book.cover && !book.coverUrl) Promise.resolve(b.getCover?.()).then(blob => {
    if (blob) { $('#d-cover').src = URL.createObjectURL(blob); $('#d-cover').hidden = false }
  }).catch(() => {})

  if (book.format === 'pdf' || view.isFixedLayout) document.body.classList.add('pdf')
  $('#flow-seg').closest('.ctl-flow').hidden = !!view.isFixedLayout
  for (const el of $$('.ctl-text')) el.hidden = !!view.isFixedLayout

  view.addEventListener('load', onSectionLoad)
  view.addEventListener('relocate', onRelocate)
  // tránh lỗi tài nguyên hỏng làm treo cả sách
  b.transformTarget?.addEventListener('data', ({ detail }) => {
    detail.data = Promise.resolve(detail.data).catch(e => { console.warn(e); return '' })
  })

  applyStyles()
  buildTOC(b.toc || [])

  goToFraction = async f => {
    try { await view.goToFraction(f) }
    catch { const n = b.sections.length; await view.goTo(Math.min(n - 1, Math.round(f * (n - 1)))) }
  }

  const saved = getProgress(bookId)
  try {
    await view.init({ lastLocation: saved?.cfi, showTextStart: !saved?.cfi })
  } catch (e) {
    console.warn('init', e); await view.next()
  }
  if (!view.lastLocation) await view.renderer.next?.()

  $('#prev-btn').hidden = $('#next-btn').hidden = false
  $('#prev-btn').addEventListener('click', () => { view.goLeft() })
  $('#next-btn').addEventListener('click', () => { view.goRight() })
  hideOverlay()
  setTimeout(() => { if (!document.querySelector('.drawer.show') && $('#panel').hidden) setUIHidden(true) }, 2500)
}

function onRelocate({ detail }) {
  const { fraction = 0, tocItem, pageItem, location: loc, cfi } = detail
  const parts = []
  if (tocItem?.label) parts.push(tocItem.label.trim())
  if (pageItem?.label) parts.push(`Trang ${pageItem.label}`)
  else if (loc?.total) parts.push(`Vị trí ${loc.current + 1} / ${loc.total}`)
  setProgressUI(fraction, parts.join(' · '))
  if (cfi || fraction) persist({ cfi, fraction, label: tocItem?.label })
  if (tocItem?.href) markCurrentTOC(tocItem.href)
}

function onSectionLoad({ detail: { doc } }) {
  doc.addEventListener('keydown', onKey)
  // chạm/click: 1/4 trái = trang trước, 1/4 phải = trang sau, giữa = ẩn/hiện thanh công cụ
  doc.addEventListener('click', e => {
    if (e.defaultPrevented || e.button !== 0) return
    if (e.target.closest?.('a[href]')) return
    if (doc.defaultView.getSelection()?.toString()) return
    const frame = doc.defaultView.frameElement
    const rect = frame?.getBoundingClientRect()
    const x = (rect?.left ?? 0) + e.clientX
    const w = innerWidth
    if (settings.flow === 'scrolled' && !view.isFixedLayout) return toggleUI()
    if (x < w * 0.25) { view.goLeft(); setUIHidden(true) }
    else if (x > w * 0.75) { view.goRight(); setUIHidden(true) }
    else toggleUI()
  })
}

// Mục lục
let tocLinks = []
function buildTOC(toc) {
  const ol = $('#toc')
  tocLinks = []
  const walk = items => items.map(item => {
    const label = (item.label || '').trim() || '—'
    const el = item.href
      ? h('a', { href: '#', 'data-href': item.href, onclick: e => { e.preventDefault(); docMode ? scrollToHeading(item.href) : view.goTo(item.href); closeDrawer() } }, label)
      : h('span', { class: 'toc-label' }, label)
    if (item.href) tocLinks.push(el)
    return h('li', {}, el, item.subitems?.length ? h('ol', {}, walk(item.subitems)) : null)
  })
  ol.replaceChildren(...walk(toc))
  if (!toc.length) ol.replaceChildren(h('li', {}, h('span', { class: 'toc-label' }, 'Sách không có mục lục.')))
}
function markCurrentTOC(href) {
  for (const a of tocLinks) {
    if (a.dataset.href === href) a.setAttribute('aria-current', 'true')
    else a.removeAttribute('aria-current')
  }
}

// Tìm kiếm
let searchRun = 0
$('#search-q').addEventListener('keydown', async e => {
  if (e.key !== 'Enter') return
  const q = e.target.value.trim()
  const run = ++searchRun
  const box = $('#search-results'); box.replaceChildren()
  if (docMode) return searchDoc(q)
  view.clearSearch()
  if (!q) { $('#search-status').textContent = ''; return }
  let count = 0
  $('#search-status').textContent = 'Đang tìm…'
  const hit = item => {
    const { pre, match, post } = item.excerpt
    return h('button', { class: 'search-hit', onclick: () => { view.goTo(item.cfi); if (innerWidth < 700) closeDrawer() } },
      pre, h('mark', {}, match), post)
  }
  for await (const r of view.search({ query: q })) {
    if (run !== searchRun) return
    if (r === 'done') break
    if (r.progress != null) { $('#search-status').textContent = `Đang tìm… ${Math.round(r.progress * 100)}%`; continue }
    if (r.subitems) {
      count += r.subitems.length
      box.append(h('div', { class: 'search-group' }, r.label || ''), ...r.subitems.map(hit))
    }
  }
  $('#search-status').textContent = count ? `${count} kết quả` : 'Không có kết quả.'
})

/* ================================================================
   MARKDOWN / TXT
   ================================================================ */
const loadScript = src => new Promise((res, rej) => {
  const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej
  document.head.append(s)
})
const slugify = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd')
  .replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-') || 'muc'

let docScroll, headings = []
async function openText(file) {
  docMode = true
  document.body.classList.add('text-doc')
  $('#flow-seg').closest('.ctl-flow').hidden = true
  loaderStatus('Đang hiển thị…')
  const text = await file.text()
  const article = h('article', { class: 'doc' })
  docScroll = h('div', { id: 'doc-scroll' }, article)
  $('#viewer').replaceWith(docScroll)

  if (book.format === 'md') {
    await Promise.all([loadScript('vendor/markdown-it.min.js'), loadScript('vendor/purify.min.js'), loadScript('vendor/hljs/highlight.min.js')])
    const md = window.markdownit({
      html: true, linkify: true, typographer: false, breaks: false,
      highlight: (str, lang) => {
        try {
          if (lang && hljs.getLanguage(lang)) return hljs.highlight(str, { language: lang, ignoreIllegals: true }).value
        } catch {}
        return ''
      },
    })
    // bỏ front matter
    const body = text.replace(/^---\s*\n[\s\S]*?\n---\s*\n/, '')
    article.innerHTML = DOMPurify.sanitize(md.render(body), { ADD_ATTR: ['target'] })
    for (const pre of article.querySelectorAll('pre > code')) pre.classList.add('hljs')
    // danh sách việc kiểu GitHub: - [ ] / - [x]
    for (const li of article.querySelectorAll('li')) {
      const first = li.firstChild?.nodeType === 3 ? li.firstChild : li.firstElementChild?.tagName === 'P' ? li.firstElementChild.firstChild : null
      const m = first?.nodeType === 3 && first.textContent.match(/^\[([ xX])\]\s+/)
      if (!m) continue
      first.textContent = first.textContent.slice(m[0].length)
      first.before(h('input', { type: 'checkbox', disabled: true, checked: m[1] !== ' ' }))
      li.style.listStyle = 'none'
    }
    fixLinks(article)
  } else {
    article.classList.add('plain')
    article.textContent = text
  }

  // heading ids + mục lục
  const used = new Set()
  headings = [...article.querySelectorAll('h1, h2, h3, h4')]
  const toc = [], stack = [{ level: 0, subitems: toc }]
  for (const el of headings) {
    let id = el.id || slugify(el.textContent); let i = 1
    while (used.has(id)) id = `${slugify(el.textContent)}-${++i}`
    used.add(id); el.id = id
    const level = +el.tagName[1]
    const item = { label: el.textContent, href: '#' + id, subitems: [] }
    while (stack.at(-1).level >= level) stack.pop()
    stack.at(-1).subitems.push(item); stack.push({ level, subitems: item.subitems })
  }
  buildTOC(toc)
  applyDocStyles()

  goToFraction = f => { docScroll.scrollTop = f * (docScroll.scrollHeight - docScroll.clientHeight) }
  let lastY = 0
  const onScroll = () => {
    const max = docScroll.scrollHeight - docScroll.clientHeight
    const f = max > 0 ? docScroll.scrollTop / max : 1
    let cur
    for (const el of headings) { if (el.offsetTop - 90 <= docScroll.scrollTop) cur = el; else break }
    setProgressUI(f, cur?.textContent || '')
    if (cur) markCurrentTOC('#' + cur.id)
    persist({ fraction: f, label: cur?.textContent, anchor: cur?.id })
    const y = docScroll.scrollTop
    if (Math.abs(y - lastY) > 30) { setUIHidden(y > lastY && y > 80); lastY = y }
  }
  docScroll.addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true })
  article.addEventListener('click', e => { if (!e.target.closest('a, button, input, pre, code, table') && !getSelection().toString()) toggleUI() })

  hideOverlay()
  const saved = getProgress(bookId)
  const hash = decodeURIComponent(location.hash.slice(1))
  requestAnimationFrame(() => {
    if (hash && document.getElementById(hash)) scrollToHeading('#' + hash)
    else if (saved?.fraction) goToFraction(saved.fraction)
    onScroll()
  })
}

function scrollToHeading(href) {
  const el = document.getElementById(decodeURIComponent(href.slice(1)))
  if (el) docScroll.scrollTo({ top: el.offsetTop - 70, behavior: 'smooth' })
}

function fixLinks(article) {
  // ảnh & link tương đối tính theo vị trí file markdown trong repo
  if (book.local || book.enc) return
  const base = new URL(fileUrl, location.href)
  loadLibrary().then(lib => {
    const byPath = new Map(lib.books.map(b => [new URL(encodePath(b.path), location.href).href, b]))
    for (const a of article.querySelectorAll('a[href]')) {
      const raw = a.getAttribute('href')
      if (raw.startsWith('#')) { a.addEventListener('click', e => { e.preventDefault(); scrollToHeading(raw) }); continue }
      if (/^[a-z]+:/i.test(raw)) { a.target = '_blank'; a.rel = 'noopener'; continue }
      const u = new URL(raw, base)
      const target = byPath.get(u.href.split('#')[0])
      if (target) a.href = `reader.html?id=${encodeURIComponent(target.id)}${u.hash}`
      else a.href = u.href
    }
  })
  for (const img of article.querySelectorAll('img[src]')) {
    const raw = img.getAttribute('src')
    if (!/^[a-z]+:/i.test(raw)) img.src = new URL(raw, base).href
    img.loading = 'lazy'
  }
}

function searchDoc(q) {
  const box = $('#search-results'); box.replaceChildren()
  if (!q) { $('#search-status').textContent = ''; return }
  const lower = q.toLowerCase()
  const blocks = [...document.querySelectorAll('.doc p, .doc li, .doc h1, .doc h2, .doc h3, .doc h4, .doc td, .doc blockquote, .doc pre, .doc.plain')]
  let count = 0
  for (const el of blocks) {
    const t = el.textContent; const i = t.toLowerCase().indexOf(lower)
    if (i < 0) continue
    count++
    const pre = t.slice(Math.max(0, i - 40), i), post = t.slice(i + q.length, i + q.length + 60)
    box.append(h('button', { class: 'search-hit', onclick: () => {
      docScroll.scrollTo({ top: el.offsetTop - 90, behavior: 'smooth' })
      el.animate?.([{ background: 'var(--accent-soft)' }, { background: 'transparent' }], 1600)
      if (innerWidth < 700) closeDrawer()
    } }, (i > 40 ? '…' : '') + pre, h('mark', {}, t.substr(i, q.length)), post + '…'))
    if (count >= 200) break
  }
  $('#search-status').textContent = count ? `${count}${count >= 200 ? '+' : ''} kết quả` : 'Không có kết quả.'
}

function applyDocStyles() {
  const a = $('.doc'); if (!a) return
  a.style.setProperty('--doc-size', settings.fontSize / 100)
  a.style.setProperty('--doc-spacing', settings.spacing + 0.1)
  a.style.setProperty('--doc-font', settings.font === 'sans' ? FONTS.sans : 'var(--font-serif)')
}

/* ---------------- Bàn phím ---------------- */
function onKey(e) {
  if (e.target.closest?.('input, textarea')) return
  const k = e.key
  if (!docMode && view) {
    if (k === 'ArrowLeft' || k === 'PageUp' || k === 'h') { view.goLeft(); setUIHidden(true) }
    else if (k === 'ArrowRight' || k === 'PageDown' || k === 'l' || (k === ' ' && settings.flow !== 'scrolled')) { e.preventDefault?.(); view.goRight(); setUIHidden(true) }
  }
  if (k === 't' || k === 'T') openDrawer('toc')
  else if (k === 'f' || k === 'F') toggleFullscreen()
  else if (k === 'a' || k === 'A') $('#settings-btn').click()
  else if (k === '/') { e.preventDefault?.(); openDrawer('search') }
  else if (k === 'Escape') { closeDrawer(); closePanel() }
}
document.addEventListener('keydown', onKey)
document.addEventListener('themechange', () => { paintSettings(); applyStyles() })

/* ---------------- Start ---------------- */
try {
  const file = await resolveSource()
  if (!book.format) book.format = formatFromName(file.name)
  if (isTextFormat(book.format)) await openText(file)
  else await openEbook(file)
} catch (e) {
  console.error(e)
  if (e.message !== 'no book') showError('Không mở được', e.userMsg || `Lỗi khi tải sách: ${e.message}. Kiểm tra kết nối mạng rồi thử lại.`,
    [h('button', { class: 'btn', onclick: () => location.reload() }, 'Thử lại')])
}
registerSW()
