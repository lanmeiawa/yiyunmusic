/**
 * 音质设置与歌曲下载
 *
 * 音质：标准 / 较高 / 极高 / 无损（无损需要账号有权限，取不到会自动回落）
 * 下载：APK 内用 CapacitorHttp 取二进制 + Filesystem 落盘；
 *      浏览器里退化成普通下载，便于桌面调试。
 * MP3 开关：打开后一律下载 MP3 音源并保存为 .mp3（避免无损体积大、部分播放器不识别）
 */
import { resolveAudioUrl } from './direct'
import { getMp3Only, getQuality } from './prefs'
import type { Track } from './api'

function safeName(track: Track): string {
  const base = `${track.name}${track.artists?.length ? ' - ' + track.artists.map((a) => a.name).join(',') : ''}`
  return base.replace(/[\\/:*?"<>|\n\r]/g, '_').slice(0, 80) || 'yiyunmusic'
}

function extFromUrl(url: string): string {
  const m = url.match(/\.(mp3|flac|m4a|aac|wav)(?:\?|$)/i)
  return (m?.[1] || 'mp3').toLowerCase()
}

function toBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf)
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, i + chunk)) as any)
  }
  return btoa(binary)
}

interface NativeHttp {
  request: (opts: any) => Promise<any>
}

export interface DownloadResult {
  name: string
  uri: string
  /** 实际下载到的格式（mp3 / flac …） */
  format: string
}

/**
 * 下载一首歌。
 * @param progress 文案回调（取地址 / 下载中 / 保存中）
 */
export async function downloadTrack(
  track: Track,
  progress?: (text: string) => void
): Promise<DownloadResult> {
  const mp3Only = getMp3Only()
  let level: string = mp3Only ? 'exhigh' : getQuality()

  progress?.('正在获取下载地址…')
  let url = await resolveAudioUrl(track.id, level)
  // 无损没权限时回落极高，别让下载直接失败
  if (!url && level !== 'exhigh') {
    level = 'exhigh'
    url = await resolveAudioUrl(track.id, level)
  }
  if (!url) throw new Error('这首歌拿不到下载地址（可能需要会员或已下架）')

  const format = mp3Only ? 'mp3' : extFromUrl(url)
  const name = `${safeName(track)}.${format}`
  progress?.('正在下载…')

  const cap = (globalThis as any).Capacitor
  const native: NativeHttp | null = cap?.Plugins?.CapacitorHttp || null

  let buffer: ArrayBuffer
  if (native) {
    const res = await native.request({ url, method: 'GET', responseType: 'arraybuffer', connectTimeout: 20000, readTimeout: 120000 })
    if (res.status >= 400) throw new Error('下载失败（HTTP ' + res.status + '）')
    buffer = res.data instanceof ArrayBuffer ? res.data : new Uint8Array(res.data).buffer
  } else {
    const res = await fetch(url)
    if (!res.ok) throw new Error('下载失败（HTTP ' + res.status + '）')
    buffer = await res.blob().then((b) => b.arrayBuffer())
  }

  const mb = (buffer.byteLength / 1048576).toFixed(1)
  progress?.(`正在保存（${mb}MB）…`)

  if (cap?.isNativePlatform?.()) {
    const { Filesystem, Directory } = await import('@capacitor/filesystem')
    const written = await Filesystem.writeFile({
      path: `Music/${name}`,
      data: toBase64(buffer),
      directory: Directory.External,
      recursive: true
    })
    return { name, uri: written.uri, format }
  }

  // 浏览器：直接触发下载
  const blob = new Blob([buffer], { type: format === 'flac' ? 'audio/flac' : 'audio/mpeg' })
  const href = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = href
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(href), 4000)
  return { name, uri: name, format }
}
