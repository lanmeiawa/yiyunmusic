import { useEffect, useRef, useState } from 'react'
import { api, coverUrl, artistText, type Track } from './api'
import { useApp } from './context'
import { usePlayer } from './player'
import { IconChevronDown, IconNext, IconPause, IconPlay, IconPrev, NetImg } from './ui'
import { LyricsScreen } from './LyricsScreen'
import { computeWordProgress, findActiveIndex, formatTime, parseLyric } from '../utils/lrc'
import type { LyricLine } from '../types'

/* ============================================================
 * 全屏播放器 + 歌词
 * ============================================================ */
export function PlayerView() {
  const { base, setPlayerOpen } = useApp()
  const p = usePlayer()
  const [lyrics, setLyrics] = useState<LyricLine[]>([])
  const [lyricMsg, setLyricMsg] = useState('')
  const [lyricsOpen, setLyricsOpen] = useState(false)
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const lineRefs = useRef<Array<HTMLDivElement | null>>([])

  const track = p.current

  useEffect(() => {
    if (!track) {
      setLyrics([])
      return
    }
    let alive = true
    setLyrics([])
    setLyricMsg('')
    api<any>(base, 'lyric', { id: track.id })
      .then((r) => {
        if (!alive) return
        const lines = parseLyric(r?.lrc?.lyric || '', r?.tlyric?.lyric || undefined, r?.klyric?.lyric || undefined)
        setLyrics(lines)
        if (!lines.length) setLyricMsg(r?.nolyric ? '纯音乐，请欣赏' : '暂无歌词')
      })
      .catch((e: any) => {
        if (!alive) return
        setLyricMsg(e?.message || '歌词加载失败')
      })
    return () => {
      alive = false
    }
  }, [track?.id, base])

  const activeIndex = findActiveIndex(lyrics, p.time)
  const progress = computeWordProgress(activeIndex >= 0 ? lyrics[activeIndex] : undefined, p.time)

  // 当前行自动滚到中间
  useEffect(() => {
    if (activeIndex < 0) return
    const wrap = scrollerRef.current
    const el = lineRefs.current[activeIndex]
    if (!wrap || !el) return
    // 用 rect 计算，避免 offsetParent 不是滚动容器时算错位置
    const elTop = el.getBoundingClientRect().top - wrap.getBoundingClientRect().top + wrap.scrollTop
    const top = elTop - wrap.clientHeight / 2 + el.clientHeight / 2
    wrap.scrollTo({ top: Math.max(0, top), behavior: 'smooth' })
  }, [activeIndex])

  if (!track) {
    return (
      <div className="player-overlay">
        <div className="player-topbar">
          <button className="icon-btn" onClick={() => setPlayerOpen(false)} aria-label="收起">
            <IconChevronDown size={26} />
          </button>
          <span className="player-tag">正在播放</span>
          <span className="topbar-spacer" />
        </div>
        <div className="player-empty">还没有正在播放的歌曲</div>
      </div>
    )
  }

  return (
    <div className="player-overlay">
      <div
        className="player-bg"
        style={track.album?.picUrl ? { backgroundImage: `url("${coverUrl(track.album.picUrl, 400)}")` } : undefined}
      />
      <div className="player-inner">
        <div className="player-topbar">
          <button className="icon-btn player-close" onClick={() => setPlayerOpen(false)} aria-label="收起播放器">
            <IconChevronDown size={26} />
          </button>
          <span className="player-tag">正在播放</span>
          <button className="lyrics-entry" onClick={() => setLyricsOpen(true)}>歌词</button>
          <span className="topbar-spacer">{p.queue.length > 0 ? `${p.index + 1} / ${p.queue.length}` : ''}</span>
        </div>

        <div className="player-body">
          <div className="player-art">
            <div className={`art-disc ${p.playing ? 'spinning' : ''}`}>
              <NetImg src={coverUrl(track.album?.picUrl, 600)} alt={track.name} />
            </div>
            <h1 className="art-title">{track.name}</h1>
            <p className="art-sub">{artistText(track)}</p>
            {track.album?.name && <p className="art-album">{track.album.name}</p>}
          </div>

          <div className="lyrics-wrap">
            {lyricMsg ? (
              <div className="lyric-placeholder">{lyricMsg}</div>
            ) : (
              <div className="lyrics-scroll" ref={scrollerRef}>
                <div className="lyrics-pad" />
                {lyrics.map((line, i) => {
                  const isActive = i === activeIndex
                  return (
                    <div
                      key={`${line.time}-${i}`}
                      ref={(el) => {
                        lineRefs.current[i] = el
                      }}
                      className={`lyric-line ${isActive ? 'active' : ''} ${
                        isActive && progress.filled > 0 && !line.words?.length ? 'filling' : ''
                      }`}
                      style={isActive ? ({ ['--p' as any]: progress.filled } as any) : undefined}
                    >
                      <span className="lyric-text">
                        {isActive && line.words?.length
                          ? line.words.map((w, wi) => (
                              <span
                                key={wi}
                                className={`lyric-word ${wi < progress.activeWord ? 'on' : ''} ${wi === progress.activeWord ? 'cur' : ''}`}
                                style={wi === progress.activeWord ? ({ ['--p' as any]: progress.wordRatio } as any) : undefined}
                              >
                                {w.text}
                              </span>
                            ))
                          : line.text}
                      </span>
                      {line.translation && <span className="lyric-trans">{line.translation}</span>}
                    </div>
                  )
                })}
                <div className="lyrics-pad" />
              </div>
            )}
          </div>
        </div>

        {p.error && <p className="player-error">{p.error}</p>}

        <div className="player-progress">
          <span className="time-now">{formatTime(p.time)}</span>
          <input
            className="seek-range"
            type="range"
            min={0}
            max={p.duration || 0}
            step={0.1}
            value={Math.min(p.time, p.duration || 0)}
            onChange={(e) => p.seek(Number(e.target.value))}
            aria-label="播放进度"
            style={{ ['--played' as any]: `${p.duration ? Math.min(100, (p.time / p.duration) * 100) : 0}%` } as any}
          />
          <span className="time-total">{formatTime(p.duration)}</span>
        </div>

        <div className="player-controls">
          <button className="ctrl-btn" onClick={p.prev} aria-label="上一首">
            <IconPrev size={30} />
          </button>
          <button className="ctrl-play" onClick={p.toggle} aria-label={p.playing ? '暂停' : '播放'}>
            {p.playing ? <IconPause size={34} /> : <IconPlay size={34} />}
          </button>
          <button className="ctrl-btn" onClick={p.next} aria-label="下一首">
            <IconNext size={30} />
          </button>
        </div>
      </div>

      {lyricsOpen && <LyricsScreen onClose={() => setLyricsOpen(false)} />}
    </div>
  )
}

/* ============================================================
 * 底部迷你播放条
 * ============================================================ */
export function MiniPlayer() {
  const { setPlayerOpen } = useApp()
  const p = usePlayer()
  if (!p.current) return null
  const track: Track = p.current
  const pct = p.duration > 0 ? Math.min(100, (p.time / p.duration) * 100) : 0

  return (
    <div className="mini-player" onClick={() => setPlayerOpen(true)}>
      <div className="mini-progress">
        <i style={{ width: `${pct}%` }} />
      </div>
      <div className="mini-cover">
        <NetImg src={coverUrl(track.album?.picUrl, 120)} alt={track.name} round />
        <span className={`mini-disc ${p.playing ? 'spinning' : ''}`} />
      </div>
      <div className="mini-info">
        <span className="mini-name">{track.name}</span>
        <span className="mini-sub">{artistText(track)}</span>
      </div>
      <button
        className="mini-btn"
        onClick={(e) => {
          e.stopPropagation()
          p.toggle()
        }}
        aria-label={p.playing ? '暂停' : '播放'}
      >
        {p.playing ? <IconPause size={22} /> : <IconPlay size={22} />}
      </button>
      <button
        className="mini-btn"
        onClick={(e) => {
          e.stopPropagation()
          p.next()
        }}
        aria-label="下一首"
      >
        <IconNext size={20} />
      </button>
    </div>
  )
}
