// Giải mã thư viện trong trình duyệt (WebCrypto: PBKDF2-SHA256 + AES-256-GCM).
// Mật khẩu không bao giờ rời khỏi thiết bị; chỉ khoá đã sinh được lưu nếu bạn chọn "Ghi nhớ".

const KEY_STORE = 'lib:vault-key'
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0))
const toB64 = buf => btoa(String.fromCharCode(...new Uint8Array(buf)))

let vaultInfo            // nội dung vault.json, hoặc null nếu thư viện không mã hoá
let cryptoKey            // CryptoKey đã mở khoá

export async function getVault() {
  if (vaultInfo !== undefined) return vaultInfo
  try {
    const r = await fetch('vault.json', { cache: 'no-cache' })
    vaultInfo = r.ok ? await r.json() : null
  } catch {
    const r = await caches?.match?.('vault.json')
    vaultInfo = r ? await r.json() : null
  }
  return vaultInfo
}

const decryptWith = async (key, data) => {
  const u8 = data instanceof Uint8Array ? data : new Uint8Array(data)
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u8.subarray(0, 12) }, key, u8.subarray(12))
}

const verify = async key => {
  try {
    const out = new TextDecoder().decode(await decryptWith(key, b64(vaultInfo.check)))
    return out === 'thu-vien-ok'
  } catch { return false }
}

async function deriveKey(password) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', hash: 'SHA-256', salt: b64(vaultInfo.salt), iterations: vaultInfo.iterations },
    base, { name: 'AES-GCM', length: 256 }, true, ['decrypt'])
}

async function loadStoredKey() {
  const raw = sessionStorage.getItem(KEY_STORE) || localStorage.getItem(KEY_STORE)
  if (!raw) return null
  try {
    const key = await crypto.subtle.importKey('raw', b64(raw), 'AES-GCM', true, ['decrypt'])
    if (await verify(key)) return key
  } catch {}
  forget()          // mật khẩu đã đổi
  return null
}

export function forget() {
  cryptoKey = null
  try { localStorage.removeItem(KEY_STORE); sessionStorage.removeItem(KEY_STORE) } catch {}
}

export async function unlock(password, remember) {
  const key = await deriveKey(password)
  if (!(await verify(key))) return false
  const raw = toB64(await crypto.subtle.exportKey('raw', key))
  try {
    if (remember) localStorage.setItem(KEY_STORE, raw)
    else sessionStorage.setItem(KEY_STORE, raw)
  } catch {}
  cryptoKey = key
  return true
}

export const isEncrypted = async () => !!(await getVault())

export async function decrypt(data) {
  if (!cryptoKey) throw new Error('locked')
  return decryptWith(cryptoKey, data)
}

/* ---------------- Màn hình nhập mật khẩu ---------------- */
function lockScreen() {
  return new Promise(resolve => {
    const wrap = document.createElement('div')
    wrap.className = 'lock'
    wrap.innerHTML = `
      <form class="lock-card" autocomplete="on">
        <div class="lock-icon"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg></div>
        <h1>Thư viện riêng</h1>
        <p>Nhập mật khẩu để mở.</p>
        <input type="text" name="username" value="thu-vien" autocomplete="username" hidden>
        <input type="password" name="password" placeholder="Mật khẩu" autocomplete="current-password" required autofocus>
        <label class="lock-remember"><input type="checkbox" name="remember" checked> Ghi nhớ trên thiết bị này</label>
        <button class="btn primary" type="submit">Mở thư viện</button>
        <div class="lock-msg" role="alert"></div>
      </form>`
    document.body.append(wrap)
    const form = wrap.querySelector('form'), msg = wrap.querySelector('.lock-msg'), btn = form.querySelector('button')
    setTimeout(() => form.password.focus(), 50)
    form.addEventListener('submit', async e => {
      e.preventDefault()
      btn.disabled = true; msg.textContent = 'Đang kiểm tra…'
      const ok = await unlock(form.password.value, form.remember.checked).catch(() => false)
      if (ok) { wrap.remove(); resolve() }
      else {
        btn.disabled = false; msg.textContent = 'Sai mật khẩu.'
        form.password.select()
        form.animate?.([{ transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'none' }], 240)
      }
    })
  })
}

/** Gọi trước khi đọc thư viện. Trả về true nếu thư viện có mã hoá. */
export async function ensureUnlocked() {
  if (!(await getVault())) return false
  if (cryptoKey) return true
  cryptoKey = await loadStoredKey()
  if (!cryptoKey) await lockScreen()
  return true
}
