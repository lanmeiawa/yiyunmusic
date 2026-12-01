import { registerPlugin } from '@capacitor/core'

export interface NativePlayerState {
  playing: boolean
  position: number
  duration: number
  buffering?: boolean
  mediaId?: string
}

interface NativePlayerPlugin {
  play(options: {
    url: string
    id: string
    title: string
    artist: string
    album: string
    cover: string
  }): Promise<void>
  setQueue(options: { items: Array<{ url: string; id: string; title: string; artist: string; album: string; cover: string }>; startIndex: number; position: number }): Promise<void>
  pause(): Promise<void>
  resume(): Promise<void>
  seek(options: { position: number }): Promise<void>
  stop(): Promise<void>
  getState(): Promise<NativePlayerState & { ready: boolean }>
  addListener(
    eventName: 'playerState',
    listener: (state: NativePlayerState) => void
  ): Promise<{ remove: () => void }>
}

/** APK 内返回原生播放器；浏览器/桌面返回 null（继续用 <audio>） */
export function nativePlayer(): NativePlayerPlugin | null {
  try {
    const cap = (globalThis as any).Capacitor
    if (!cap?.isNativePlatform?.()) return null
    return registerPlugin<NativePlayerPlugin>('YiyunPlayer')
  } catch {
    return null
  }
}
