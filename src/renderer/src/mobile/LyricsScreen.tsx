import { useEffect, useRef, useState } from 'react'
import { api, coverUrl, artistText } from './api'
import { usePlayer } from './player'
import { findActiveIndex, parseLyric } from '../utils/lrc'
import type { LyricLine } from '../types'

/**
 * 独立歌词页：只留歌词和封面氛围，去掉封面/控制按钮的干扰。
 * 从播放页右上角「歌词」进入。
 */
export function LyricsScreen({ onClose }: { onClose: () => void }) {
  const p = usePlayer()
  const track = p.current
  const [lines, setLines] = useState<LyricLine[]>([])
  const [msg, setMsg] = useState('')
  const scroller = useRef<HTMLDivElement | null>(null)
  const lineRefs = useRef<Array<HTMLDivElement | null>>([])

  useEffect(() => {
    if (!track) return
    let alive = true
    setLines([])
    setMsg('')
    api<any>('', 'lyric', { id: track.id })
      .then((res) => {
        if (!alive) return
        const raw = res?.lrc?.lyric || ''
        const trans = res?.tlyric?.lyric || ''
        if (!raw) {
          setMsg('这首歌还没有歌词')
          return
        }
        const parsed = parseLyric(raw)
        if (trans) {
          const tLines = parseLyric(trans)
          parsed.forEach((l) => {
            const hit = tLines.find((x) => Math.abs(x.time - l.time) < 0.35)
            if (hit) l.translation = hit.text
          })
        }
        setLines(parsed)
      })
      .catch(() => alive && setMsg('歌词加载失败，请检查网络'))
    return () => {
      alive = false
    }
  }, [track?.id])

  const active = findActiveIndex(lines, p.time)

  useEffect(() => {
    const el = lineRefs.current[active]
    const wrap = scroller.current
    if (!el || !wrap) return
    wrap.scrollTo({ top: Math.max(0, el.offsetTop - wrap.clientHeight / 2 + el.clientHeight / 2), behavior: 'smooth' })
  }, [active])

  if (!track) return null

  return (
    <div className="lyrics-screen">
      <div
        className="lyrics-screen-bg"
        style={track.album?.picUrl ? { backgroundImage: `url("${coverUrl(track.album.picUrl, 600)}")` } : undefined}
      />
      <div className="lyrics-screen-top">
        <button className="lyrics-close" onClick={onClose} aria-label="关闭歌词">✕</button>
        <div className="lyrics-screen-meta">
          <span className="lyrics-screen-title">{track.name}</span>
          <span className="lyrics-screen-artist">{artistText(track)}</span>
        </div>
      </div>

      <div className="lyrics-screen-scroll" ref={scroller}>
        <div className="lyrics-screen-pad" />
        {lines.length > 0 ? (
          lines.map((l, i) => (
            <div
              key={i}
              ref={(el) => { lineRefs.current[i] = el }}
              className={`lyrics-line ${i === active ? 'active' : ''} ${l.text ? '' : 'empty'}`}
            >
              <span>{l.text || '♪'}</span>
              {l.translation && <i>{l.translation}</i>}
            </div>
          ))
        ) : (
          <div className="lyrics-screen-msg">{msg || '正在加载歌词…'}</div>
        )}
        <div className="lyrics-screen-pad" />
      </div>

      <div className="lyrics-screen-foot">
        <span>{p.playing ? '正在播放' : '已暂停'}</span>
        <span>{p.queue.length ? `${p.index + 1} / ${p.queue.length}` : ''}</span>
      </div>
    </div>
  )
}
