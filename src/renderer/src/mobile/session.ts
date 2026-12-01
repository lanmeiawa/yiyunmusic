/** 手机端登录态（cookie）本地存储与小工具 */

export const COOKIE_KEY = 'yiyun.mobile.cookie'

export function getCookie(): string {
  try {
    return localStorage.getItem(COOKIE_KEY) || ''
  } catch {
    return ''
  }
}

export function saveCookie(cookie: string): void {
  try {
    if (cookie) localStorage.setItem(COOKIE_KEY, cookie)
    else localStorage.removeItem(COOKIE_KEY)
  } catch {
    /* 隐私模式忽略 */
  }
}

/** 把响应里的 Set-Cookie 合并进现有 cookie（同名覆盖） */
export function mergeCookie(current: string, incoming: string): string {
  const parse = (raw: string) => {
    const map = new Map<string, string>()
    for (const part of (raw || '').split(';')) {
      const kv = part.trim()
      if (!kv.includes('=')) continue
      const i = kv.indexOf('=')
      const k = kv.slice(0, i).trim()
      const v = kv.slice(i + 1).trim()
      if (!k) continue
      // 删除型 cookie：Max-Age=0 之类在这里没有意义，空值视为清除
      if (v === '' || v === '""') map.delete(k)
      else map.set(k, `${k}=${v}`)
    }
    return map
  }
  const merged = parse(current)
  for (const [k, v] of parse(incoming)) merged.set(k, v)
  return [...merged.values()].join('; ')
}
