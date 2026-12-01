/**
 * 手机端数据层（直连网易云，不依赖电脑端）
 *
 * 界面层只认「接口名 + 参数」，具体怎么请求由 direct.ts 决定；
 * 这里保留与旧版一致的导出，避免改动各页面。
 */
import { directApi } from './direct'
import { getCookie, saveCookie } from './session'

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
  /** 电台直播流地址：有它就跳过取音源 */
  streamUrl?: string
}

export interface Playlist {
  id: number
  name: string
  coverImgUrl?: string
  trackCount?: number
  playCount?: number
  creator?: { nickname?: string }
}

export interface Profile {
  userId: number
  nickname: string
  avatarUrl?: string
  vipType?: number
}

/**
 * 统一的接口调用。
 * 第一个参数保留（旧代码都传了 base），现在直连网易云，用不到。
 */
export async function api<T = any>(_base: string, name: string, params: Record<string, any> = {}): Promise<T> {
  try {
    return (await directApi(name, params)) as T
  } catch (e: any) {
    throw new Error(e?.message || '网络请求失败，请检查网络后重试')
  }
}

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

/* ============ 登录态 ============ */

export function saveAccountCookie(cookie: string): void {
  saveCookie(cookie)
}

export function getAccountCookie(): string {
  return getCookie()
}

/** 取二维码登录的 key */
export async function qrKey(_base = ''): Promise<string> {
  const res: any = await api('', 'login_qr_key', {})
  return res?.data?.unikey || ''
}

/** 用 key 生成二维码图片（dataURL） */
export async function qrImage(_base: string, key: string): Promise<string> {
  const QRCode = (await import('qrcode')).default
  return QRCode.toDataURL(`https://music.163.com/login?codekey=${key}`, {
    margin: 1,
    width: 420,
    color: { dark: '#000000', light: '#ffffff' }
  })
}

/** 轮询扫码状态：800 过期 / 801 等待 / 802 已扫待确认 / 803 成功 */
export async function qrCheck(_base: string, key: string): Promise<any> {
  return api('', 'login_qr_check', { key })
}

/** 手机号 + 密码登录 */
export async function loginByPassword(_base: string, phone: string, password: string): Promise<any> {
  return api('', 'login_cellphone', { phone, password, countrycode: '86' })
}

/** 手机号 + 短信验证码登录 */
export async function loginByCaptcha(_base: string, phone: string, captcha: string): Promise<any> {
  return api('', 'login_cellphone', { phone, captcha, countrycode: '86' })
}

/** 发送短信验证码 */
export async function sendCaptcha(_base: string, phone: string): Promise<any> {
  return api('', 'captcha_sent', { phone, ctcode: '86' })
}

/**
 * 搜索结果只带 picId、不带封面地址，补一次歌曲详情；
 * 顺带把时长/专辑信息补全（每批 50 首，一次请求）。
 */
export async function hydrateTracks(list: Track[]): Promise<Track[]> {
  if (!list.length) return list
  const out = [...list]
  const ids = out.map((t) => t.id)
  try {
    for (let i = 0; i < ids.length; i += 50) {
      const batch = ids.slice(i, i + 50)
      const res: any = await api('', 'song_detail', { ids: batch.join(',') })
      const songs: any[] = res?.songs || []
      const byId = new Map<number, any>(songs.map((s) => [s.id, s]))
      for (let k = 0; k < batch.length; k++) {
        const full = byId.get(batch[k])
        if (!full) continue
        const idx = i + k
        out[idx] = {
          ...out[idx],
          album: {
            id: full.al?.id || out[idx].album.id,
            name: full.al?.name || out[idx].album.name,
            picUrl: full.al?.picUrl || out[idx].album.picUrl
          },
          duration: full.dt || out[idx].duration,
          artists: (full.ar || []).map((a: any) => ({ id: a.id, name: a.name }))
        }
      }
    }
  } catch {
    /* 补详情失败不影响主流程，封面留空即可 */
  }
  return out
}
