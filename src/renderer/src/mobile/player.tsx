import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { resolveAudioUrl } from './direct'
import { nativePlayer } from './nativePlayer'
import type { Track } from './api'

export interface PlayerState {
  queue: Track[]
  index: number
  playing: boolean
  time: number
  duration: number
  loading: boolean
  error: string
  current: Track | undefined
}

export interface PlayerApi extends PlayerState {
  playQueue: (list: Track[], start?: number) => void
  toggle: () => void
  next: () => void
  prev: () => void
  seek: (t: number) => void
}

const Ctx = createContext<PlayerApi | null>(null)

export function usePlayer(): PlayerApi {
  const v = useContext(Ctx)
  if (!v) throw new Error('usePlayer must be used inside PlayerProvider')
  return v
}

export function PlayerProvider(props: { base: string; onPlayTrack?: (t: Track) => void; children: ReactNode }) {
  const { base, onPlayTrack } = props
  const [queue, setQueue] = useState<Track[]>([])
  const [index, setIndex] = useState(-1)
  const [playing, setPlaying] = useState(false)
  const [time, setTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  // 每次点播都 +1，保证「同一首歌再点一次」也能重新开始
  const [playToken, setPlayToken] = useState(0)
  const timeRef = useRef(0)
  useEffect(() => { timeRef.current = time }, [time])

  const indexRef = useRef(-1)
  const queueRef = useRef<Track[]>([])
  useEffect(() => {
    indexRef.current = index
  }, [index])
  useEffect(() => {
    queueRef.current = queue
  }, [queue])

  // APK 内用原生 ExoPlayer（系统媒体卡/锁屏才会认），浏览器仍用 <audio>
  const native = useMemo(() => nativePlayer(), [])
  const useNative = !!native

  const audio = useMemo(() => {
    const el = new Audio()
    el.preload = 'auto'
    el.className = 'mobile-audio'
    return el
  }, [])

  // 挂到 DOM 里方便调试 / 排查播放进度（隐藏，不占布局）
  useEffect(() => {
    audio.style.display = 'none'
    document.body.appendChild(audio)
    return () => {
      audio.remove()
    }
  }, [audio])

  const current = index >= 0 ? queue[index] : undefined

  useEffect(() => {
    const onTime = () => setTime(audio.currentTime || 0)
    const onMeta = () => {
      setDuration(isFinite(audio.duration) ? audio.duration : 0)
      setLoading(false)
    }
    const onPlay = () => {
      setPlaying(true)
      setLoading(false)
    }
    const onPause = () => setPlaying(false)
    const onWaiting = () => setLoading(true)
    const onEnded = () => {
      const i = indexRef.current
      if (i + 1 < queueRef.current.length) setIndex(i + 1)
      else {
        setPlaying(false)
        setTime(0)
      }
    }
    const onErr = () => {
      setLoading(false)
      setPlaying(false)
      setError('音频加载失败：可能该歌曲需要登录、有版权限制，或当前网络异常')
    }
    audio.addEventListener('timeupdate', onTime)
    audio.addEventListener('loadedmetadata', onMeta)
    audio.addEventListener('durationchange', onMeta)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('playing', onPlay)
    audio.addEventListener('pause', onPause)
    audio.addEventListener('waiting', onWaiting)
    audio.addEventListener('ended', onEnded)
    audio.addEventListener('error', onErr)
    return () => {
      audio.pause()
      audio.removeEventListener('timeupdate', onTime)
      audio.removeEventListener('loadedmetadata', onMeta)
      audio.removeEventListener('durationchange', onMeta)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('playing', onPlay)
      audio.removeEventListener('pause', onPause)
      audio.removeEventListener('waiting', onWaiting)
      audio.removeEventListener('ended', onEnded)
      audio.removeEventListener('error', onErr)
    }
  }, [audio])

  // 切歌：换 src 并开始播放
  useEffect(() => {
    if (!current) return
    setError('')
    setTime(0)
    setDuration(0)
    setLoading(true)
    audio.pause()
    // 直连网易云取音源：可能要等接口，拿到再设 src
    let cancelled = false
    ;(async () => {
      try {
        const url = current.streamUrl || (await resolveAudioUrl(current.id))
        if (cancelled) return
        if (!url) {
          setError('这首歌暂时拿不到播放地址（可能需要会员）')
          setLoading(false)
          setPlaying(false)
          return
        }
        if (native) {
          try {
            await native.play({
              url,
              id: String(current.id),
              title: current.name,
              artist: current.artists?.map((a) => a.name).join(' / ') || '',
              album: current.album?.name || '',
              cover: current.album?.picUrl || ''
            })
            if (cancelled) return
            setPlaying(true)
            setLoading(false)
            onPlayTrack?.(current)
            return
          } catch (e) {
            // 原生播放不可用（机型/系统限制）时，自动回退到网页播放，保证能出声
            console.warn('原生播放失败，回退网页播放:', e)
          }
        }
        audio.src = url
        audio.load()
        const p = audio.play()
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            setLoading(false)
            setPlaying(false)
          })
        }
        onPlayTrack?.(current)
      } catch (e: any) {
        if (cancelled) return
        setError(e?.message || '获取播放地址失败')
        setLoading(false)
        setPlaying(false)
      }
    })()
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, base, playToken])

  const toggle = useCallback(() => {
    if (!current) return
    if (native) {
      if (playing) {
        setPlaying(false)
        native.pause().catch(() => {})
      } else {
        setPlaying(true)
        native.resume().catch(() => {})
      }
      return
    }
    if (audio.paused) {
      const p = audio.play()
      if (p && typeof p.catch === 'function') p.catch(() => setError('无法播放，请再点一次播放按钮'))
    } else {
      audio.pause()
    }
  }, [audio, current])

  const playQueue = useCallback((list: Track[], start = 0) => {
    if (!list.length) return
    setQueue(list)
    setIndex(Math.max(0, Math.min(start, list.length - 1)))
    setPlayToken((v) => v + 1)
  }, [])

  const next = useCallback(() => {
    const i = indexRef.current
    if (i + 1 < queueRef.current.length) setIndex(i + 1)
    else {
      audio.pause()
      setPlaying(false)
      setTime(0)
      setDuration(0)
    }
  }, [audio])

  const prev = useCallback(() => {
      if (native && playing && time > 4) {
      native.seek({ position: 0 }).catch(() => {})
      return
    }
    if (indexRef.current > 0) setIndex(indexRef.current - 1)
    else if (!native) audio.currentTime = 0
  }, [audio, native, playing, time])

  const seek = useCallback(
    (t: number) => {
      if (!current) return
      if (native) {
        native.seek({ position: t }).catch(() => {})
        setTime(t)
        return
      }
      const dur = isFinite(audio.duration) ? audio.duration : 0
      audio.currentTime = Math.max(0, Math.min(dur || t, t))
      setTime(audio.currentTime)
    },
    [audio, current, native]
  )

  useEffect(() => {
    if (!native) return
    let alive = true
    const tick = async () => {
      try {
        const s = await native.getState()
        if (!alive) return
        setPlaying(!!s.playing)
        if (typeof s.position === 'number') setTime(s.position)
        if (typeof s.duration === 'number' && s.duration > 0) setDuration(s.duration)
        if (s.mediaId && current && s.mediaId !== String(current.id)) {
          const i = queueRef.current.findIndex((t) => String(t.id) === s.mediaId)
          if (i >= 0) setIndex(i)
        }
        setLoading(!!s.buffering)
      } catch {
        /* 单次失败忽略 */
      }
    }
    tick()
    const timer = window.setInterval(tick, 500)
    return () => {
      alive = false
      window.clearInterval(timer)
    }
  }, [native])

  // 把整个队列塞给 ExoPlayer：系统媒体卡才会出现「上一首 / 下一首」
  useEffect(() => {
    if (!native || queue.length < 2) return
    let cancelled = false
    ;(async () => {
      const items: Array<{ url: string; id: string; title: string; artist: string; album: string; cover: string }> = []
      const limit = Math.min(queue.length, 30)
      for (let i = 0; i < limit; i += 4) {
        const chunk = queue.slice(i, i + 4)
        const done = await Promise.all(
          chunk.map(async (t) => {
            let url = t.streamUrl || ''
            if (!url) {
              try {
                url = await resolveAudioUrl(t.id)
              } catch {
                url = ''
              }
            }
            return {
              url,
              id: String(t.id),
              title: t.name,
              artist: t.artists?.map((a) => a.name).join(' / ') || '',
              album: t.album?.name || '',
              cover: t.album?.picUrl || ''
            }
          })
        )
        if (cancelled) return
        items.push(...done.filter((x) => !!x.url))
      }
      if (cancelled || items.length === 0) return
      const idx = Math.max(0, items.findIndex((x) => x.id === String(current?.id)))
      try {
        await native.setQueue({ items, startIndex: idx, position: timeRef.current || 0 })
      } catch {
        /* 失败不影响当前播放 */
      }
    })()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queue, native])

  const value: PlayerApi = {
    queue,
    index,
    playing,
    time,
    duration,
    loading,
    error,
    current,
    playQueue,
    toggle,
    next,
    prev,
    seek
  }

  return <Ctx.Provider value={value}>{props.children}</Ctx.Provider>
}
