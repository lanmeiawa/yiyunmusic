/**
 * 手机端接口层
 *
 * 手机端不跑 Node，所有数据都走桌面端在局域网里开出来的 HTTP 接口桥
 * （src/main/mobile-bridge.ts）：
 *   GET /ping                健康检查
 *   GET /api/<name>?params   等价于桌面端 callApi(name, params)
 *   GET /audio/<id>?level    302 跳真实音源，给 <audio> 用
 */

export const API_KEY = 'yiyun.mobile.api'
export const DEFAULT_BASE = 'http://127.0.0.1:31900'
export const RECENT_KEY = 'yiyun.mobile.recent'
export const HISTORY_KEY = 'yiyun.mobile.history'

export interface Artist {
  id?: number
  name: string
}

export interface Album {
  id?: number
  name: string
  picUrl?: string
}

export interface Track {
  id: number
  name: string
  artists: Artist[]
  album: Album
  duration: number
  fee?: number
  alias?: string[]
}

export interface Playlist {
  id: number
  name: string
  coverImgUrl?: string
  trackCount?: number
  playCount?: number
  specialType?: number
  creator?: { nickname?: string }
}

export interface Profile {
  userId: number
  nickname: string
  avatarUrl?: string
  vipType?: number
}

/** 把用户随手输入的地址整理成 `http://host:port` */
export function normalizeBase(raw: string): string {
  let v = (raw || '').trim()
  if (!v) return ''
  if (!/^https?:\/\//i.test(v)) v = 'http://' + v
  v = v.replace(/\/+$/, '')
  try {
    const u = new URL(v)
    // 只填了 IP / 域名时补默认端口
    if (!u.port && u.protocol === 'http:' && (u.hostname === '127.0.0.1' || u.hostname === 'localhost' || /^\d+\.\d+\.\d+\.\d+$/.test(u.hostname))) {
      v = `${u.protocol}//${u.host}:31900`
    }
    if (u.port === '80' && u.protocol === 'http:') v = `${u.protocol}//${u.hostname}`
  } catch {
    return ''
  }
  return v
}

export function getBase(): string {
  try {
    return normalizeBase(localStorage.getItem(API_KEY) || '')
  } catch {
    return ''
  }
}

export function saveBase(base: string): string {
  const v = normalizeBase(base)
  try {
    if (v) localStorage.setItem(API_KEY, v)
    else localStorage.removeItem(API_KEY)
  } catch {
    /* localStorage 不可用时仅内存生效 */
  }
  return v
}

/** 接口请求：统一超时 + 可读错误 */
export async function api<T = any>(base: string, name: string, params: Record<string, any> = {}): Promise<T> {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') qs.set(k, String(v))
  }
  const url = `${base}/api/${encodeURIComponent(name)}${qs.toString() ? `?${qs.toString()}` : ''}`
  // 手机端自己的登录态：随每个请求带给电脑端，电脑端只透传不落盘
  // 始终带这个头（哪怕是空串）：告诉电脑端「用我自己的会话，别用桌面端的」
  const headers: Record<string, string> = {
    'X-Yiyun-Cookie': encodeURIComponent(getAccountCookie())
  }
  let res: Response
  try {
    res = await fetch(url, { headers, signal: AbortSignal.timeout(15000) })
  } catch {
    throw new Error('连接电脑端失败：请确认电脑上的 yiyunmusic 正在运行，手机与电脑在同一 Wi-Fi')
  }
  if (!res.ok) throw new Error(`接口 ${name} 请求失败（HTTP ${res.status}）`)
  let body: any = null
  try {
    body = await res.json()
  } catch {
    throw new Error('电脑端返回的数据无法解析')
  }
  if (body && typeof body.code === 'number' && body.code >= 400) {
    throw new Error(body.message || body.msg || `接口 ${name} 返回错误 ${body.code}`)
  }
  return body as T
}

export interface PingResult {
  ok: boolean
  app?: string
  version?: string
  name?: string
}

export async function ping(base: string): Promise<PingResult> {
  const url = `${normalizeBase(base)}/ping`
  let res: Response
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(6000) })
  } catch {
    throw new Error('连不上，检查地址、端口和 Wi-Fi')
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data: any = await res.json().catch(() => null)
  if (!data?.ok || data?.app !== 'yiyunmusic') throw new Error('这个地址不是 yiyunmusic 的接口桥')
  return data
}

/** 歌曲统一成 Track */
export function mapTrack(s: any): Track {
  return {
    id: s.id,
    name: s.name || '未知歌曲',
    artists: (s.ar || s.artists || []).map((a: any) => ({ id: a.id, name: a.name || '未知歌手' })),
    album: {
      id: (s.al || s.album)?.id || 0,
      name: (s.al || s.album)?.name || '',
      picUrl: (s.al || s.album)?.picUrl || ''
    },
    duration: s.dt || s.duration || 0,
    fee: s.fee,
    alias: s.alia || s.alias
  }
}

/** 封面地址：追加尺寸参数省流量 */
export function coverUrl(url?: string, size = 300): string {
  if (!url) return ''
  if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('file:')) return url
  return url.includes('?') ? url : `${url}?param=${size}y${size}`
}

export function audioUrl(base: string, id: number, level = 'exhigh'): string {
  return `${base}/audio/${id}?level=${level}`
}

export function artistText(track: Track): string {
  return track.artists.map((a) => a.name).join(' / ') || '未知歌手'
}

// ===== 最近播放（本地保存，不依赖登录）=====
export function loadRecent(): Track[] {
  try {
    const raw = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    return Array.isArray(raw) ? raw.filter((t) => t && typeof t.id === 'number') : []
  } catch {
    return []
  }
}

export function pushRecent(track: Track): Track[] {
  const list = [track, ...loadRecent().filter((t) => t.id !== track.id)].slice(0, 40)
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    /* 忽略配额错误 */
  }
  return list
}

export function clearRecent(): void {
  try {
    localStorage.removeItem(RECENT_KEY)
  } catch {
    /* ignore */
  }
}

export function loadHistory(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]')
    return Array.isArray(raw) ? raw.filter((x) => typeof x === 'string').slice(0, 12) : []
  } catch {
    return []
  }
}

export function pushHistory(kw: string): string[] {
  const list = [kw, ...loadHistory().filter((x) => x !== kw)].slice(0, 12)
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list))
  } catch {
    /* ignore */
  }
  return list
}

export function clearHistory(): void {
  try {
    localStorage.removeItem(HISTORY_KEY)
  } catch {
    /* ignore */
  }
}

/* ============ 手机端自己的登录态 ============ */

export const COOKIE_KEY = 'yiyun.mobile.cookie'

export function getAccountCookie(): string {
  try {
    return localStorage.getItem(COOKIE_KEY) || ''
  } catch {
    return ''
  }
}

export function saveAccountCookie(cookie: string): void {
  try {
    if (cookie) localStorage.setItem(COOKIE_KEY, cookie)
    else localStorage.removeItem(COOKIE_KEY)
  } catch {
    /* 隐私模式写不进去时忽略，下次仍需登录 */
  }
}

/** 取二维码登录的 key */
export async function qrKey(base: string): Promise<string> {
  const res = await api<any>(base, 'login_qr_key', {})
  return res?.data?.unikey || ''
}

/** 用 key 生成二维码图片（dataURL） */
export async function qrImage(base: string, key: string): Promise<string> {
  const res = await api<any>(base, 'login_qr_create', { key, qrimg: 'true' })
  return res?.data?.qrimg || ''
}

/** 轮询扫码状态：800 过期 / 801 等待 / 802 已扫待确认 / 803 成功（含 cookie） */
export async function qrCheck(base: string, key: string): Promise<any> {
  return api<any>(base, 'login_qr_check', { key })
}

/** 手机号 + 密码登录 */
export async function loginByPassword(base: string, phone: string, password: string): Promise<any> {
  return api<any>(base, 'login_cellphone', { phone, password, countrycode: '86' })
}

/** 手机号 + 短信验证码登录 */
export async function loginByCaptcha(base: string, phone: string, captcha: string): Promise<any> {
  return api<any>(base, 'login_cellphone', { phone, captcha, countrycode: '86' })
}

/** 发送短信验证码（ctcode 86 = 中国大陆） */
export async function sendCaptcha(base: string, phone: string): Promise<any> {
  return api<any>(base, 'captcha_sent', { phone, ctcode: '86' })
}
