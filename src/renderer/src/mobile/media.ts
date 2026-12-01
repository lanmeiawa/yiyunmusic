/**
 * 原生媒体会话桥接（仅 APK 内生效）
 *
 * 把当前歌曲的标题/歌手/封面/进度同步给安卓的 MediaSession：
 * 锁屏、通知栏、控制中心，以及 OPPO 流体云 / 小米焦点通知这类厂商 UI 都读它。
 */
import { registerPlugin } from '@capacitor/core'
import type { Track } from './api'

interface YiyunMediaPlugin {
  update(options: {
    title: string
    artist: string
    album: string
    cover: string
    duration: number
    position: number
    playing: boolean
    mediaId?: string
    /** ColorOS 锁屏歌词协议：MediaMetadata["lyricInfo"] 的 JSON 字符串 */
    lyricInfo?: string
  }): Promise<void>
  clear(): Promise<void>
  addListener(
    eventName: 'mediaAction',
    listener: (e: { action: string; position?: number }) => void
  ): Promise<{ remove: () => void }>
}

function nativePlugin(): YiyunMediaPlugin | null {
  try {
    const cap = (globalThis as any).Capacitor
    if (!cap?.isNativePlatform?.()) return null
    return registerPlugin<YiyunMediaPlugin>('YiyunMedia')
  } catch {
    return null
  }
}

const plugin = nativePlugin()

/** 当前歌词（由播放页在取到歌词后写入，随下一次会话更新一起发出） */
let lyricCache: { trackId: number; lyric: string; translation: string } = { trackId: 0, lyric: '', translation: '' }

export function setMediaLyric(trackId: number, lyric: string, translation: string): void {
  lyricCache = { trackId, lyric: lyric || '', translation: translation || '' }
}

export function hasNativeMedia(): boolean {
  return !!plugin
}

/** 推送元数据与播放状态 */
export function updateMediaSession(track: Track | undefined, playing: boolean, position: number, duration: number): void {
  if (!plugin) return
  if (!track) {
    plugin.clear().catch(() => {})
    return
  }
  const artist = track.artists?.map((a) => a.name).join(' / ') || ''
  const hasLyric = lyricCache.trackId === track.id && !!lyricCache.lyric
  const lyricInfo = hasLyric
    ? JSON.stringify({
        songName: track.name,
        artist,
        songId: String(track.id),
        album: track.album?.name || '',
        lyricType: 0,
        lyric: lyricCache.lyric,
        translationLyric: lyricCache.translation || undefined,
        noLyric: false,
        provider: 'com.yiyun.mobile',
        source: 'com.yiyun.mobile-v2',
        trackKey: `${track.id}|${track.name}|${artist}|${Math.round((duration || track.duration / 1000 || 0) / 1000)}`,
        sessionGeneration: Math.max(1, Math.abs(track.id) % 100000)
      })
    : ''

  plugin
    .update({
      title: track.name,
      artist,
      album: track.album?.name || '',
      cover: track.album?.picUrl || '',
      duration: duration || track.duration / 1000 || 0,
      position: position || 0,
      playing,
      mediaId: String(track.id),
      lyricInfo
    })
    .catch(() => {})
}

export function clearMediaSession(): void {
  plugin?.clear().catch(() => {})
}

/** 监听通知栏 / 锁屏 / 耳机按键的操作 */
export function onMediaAction(cb: (action: string, position?: number) => void): () => void {
  if (!plugin) return () => {}
  let handle: { remove: () => void } | null = null
  plugin
    .addListener('mediaAction', (e) => cb(e.action, e.position))
    .then((h) => {
      handle = h
    })
    .catch(() => {})
  return () => handle?.remove()
}
