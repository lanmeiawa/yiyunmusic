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
  plugin
    .update({
      title: track.name,
      artist: track.artists?.map((a) => a.name).join(' / ') || '',
      album: track.album?.name || '',
      cover: track.album?.picUrl || '',
      duration: duration || track.duration / 1000 || 0,
      position: position || 0,
      playing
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
