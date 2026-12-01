/**
 * 网易云 weapi 直连客户端（手机端专用，不依赖电脑端）
 *
 * 请求流程与官方 Web 端一致：
 *   1. 参数 JSON 用固定密钥 AES-128-CBC 加密一次
 *   2. 再用随机 16 位密钥加密一次 → params
 *   3. 随机密钥倒序后 RSA 加密 → encSecKey
 *
 * 跨域：APK 内用 CapacitorHttp 原生请求（不受 CORS 限制）；
 * 浏览器里退化为 fetch（同源策略会拦，仅用于桌面调试）。
 */

const IV = '0102030405060708'
const PRESET_KEY = '0CoJUm6Qyw8W8jud'
const PUB_KEY = '010001'
const MODULUS =
  '00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4' +
  'ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813c' +
  'fe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7'

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36'

const encoder = new TextEncoder()

/** PKCS#7 填充（WebCrypto 的 AES-CBC 不会自动补位） */
function pkcs7(text: string): Uint8Array {
  const raw = encoder.encode(text)
  const pad = 16 - (raw.length % 16)
  const out = new Uint8Array(raw.length + pad)
  out.set(raw)
  out.fill(pad, raw.length)
  return out
}

async function aesEncrypt(text: string, key: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey('raw', encoder.encode(key), { name: 'AES-CBC' }, false, ['encrypt'])
  const buf = await crypto.subtle.encrypt({ name: 'AES-CBC', iv: encoder.encode(IV) }, cryptoKey, pkcs7(text))
  const bytes = new Uint8Array(buf)
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i])
  return btoa(s)
}

/** RSA 公钥加密（PKCS#1 v1.5 无填充块的裸模幂，与官方实现一致） */
function rsaEncrypt(text: string): string {
  const reversed = text.split('').reverse().join('')
  let hex = ''
  for (const b of encoder.encode(reversed)) hex += b.toString(16).padStart(2, '0')
  const m = BigInt('0x' + hex)
  const e = BigInt('0x' + PUB_KEY)
  const n = BigInt('0x' + MODULUS)
  let result = 1n
  let base = m % n
  let exp = e
  while (exp > 0n) {
    if (exp & 1n) result = (result * base) % n
    base = (base * base) % n
    exp >>= 1n
  }
  return result.toString(16).padStart(256, '0')
}

const RANDOM_CHARS = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
function randomKey(): string {
  let s = ''
  const arr = new Uint32Array(16)
  crypto.getRandomValues(arr)
  for (let i = 0; i < 16; i++) s += RANDOM_CHARS[arr[i] % RANDOM_CHARS.length]
  return s
}

export async function buildWeapi(data: Record<string, any>) {
  const text = JSON.stringify(data)
  const secret = randomKey()
  const once = await aesEncrypt(text, PRESET_KEY)
  const params = await aesEncrypt(once, secret)
  return { params, encSecKey: rsaEncrypt(secret) }
}

export interface WeapiResult<T = any> {
  body: T
  /** 响应头里的 Set-Cookie 合并结果（登录成功后才有） */
  setCookie: string
}

/** 把 Set-Cookie 数组/字符串合并成 `k=v; k2=v2` */
function joinSetCookie(raw: any): string {
  if (!raw) return ''
  const list: string[] = Array.isArray(raw) ? raw : [String(raw)]
  const pairs: string[] = []
  for (const item of list) {
    const first = item.split(';')[0].trim()
    if (first && first.includes('=')) pairs.push(first)
  }
  // 同名后写覆盖先写
  const map = new Map<string, string>()
  for (const p of pairs) {
    const k = p.slice(0, p.indexOf('='))
    map.set(k, p)
  }
  return [...map.values()].join('; ')
}

interface NativeHttp {
  request: (opts: any) => Promise<any>
}

function nativeHttp(): NativeHttp | null {
  const cap = (globalThis as any).Capacitor
  return cap?.Plugins?.CapacitorHttp || null
}

/** 发一个 weapi 请求 */
export async function weapi<T = any>(
  path: string,
  data: Record<string, any> = {},
  cookie = ''
): Promise<WeapiResult<T>> {
  const { params, encSecKey } = await buildWeapi({ ...data, csrf_token: cookie ? readCsrf(cookie) : '' })
  const payload = `params=${encodeURIComponent(params)}&encSecKey=${encodeURIComponent(encSecKey)}`
  const url = `https://music.163.com${path}`
  const headers: Record<string, string> = {
    'Content-Type': 'application/x-www-form-urlencoded',
    Referer: 'https://music.163.com/',
    Origin: 'https://music.163.com',
    'User-Agent': UA
  }
  if (cookie) headers.Cookie = cookie

  const native = nativeHttp()
  if (native) {
    const res = await native.request({
      url,
      method: 'POST',
      headers,
      data: payload,
      responseType: 'json',
      connectTimeout: 15000,
      readTimeout: 15000
    })
    const body = typeof res.data === 'string' ? JSON.parse(res.data) : res.data
    return { body, setCookie: joinSetCookie(res.headers?.['set-cookie'] || res.headers?.['Set-Cookie']) }
  }

  // 浏览器 / 调试环境
  const res = await fetch(url, { method: 'POST', headers, body: payload })
  const body = await res.json()
  return { body, setCookie: joinSetCookie(res.headers.get('set-cookie')) }
}

function readCsrf(cookie: string): string {
  const m = cookie.match(/__csrf=([^;]+)/)
  return m ? m[1] : ''
}
