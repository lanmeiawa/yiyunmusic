/** 电台页：全球电台（RadioBrowser 公共 API，无需 key） */
import { useEffect, useMemo, useState } from 'react'
import { usePlayer } from './player'
import { useApp } from './context'
import { Empty, ErrorBox, IconRefresh, IconSearch, Loading, NetImg } from './ui'
import type { Track } from './api'

const HOSTS = ['https://de1.api.radio-browser.info', 'https://nl1.api.radio-browser.info', 'https://at1.api.radio-browser.info']

interface Station {
  stationuuid: string
  name: string
  url: string
  url_resolved?: string
  favicon?: string
  country?: string
  countrycode?: string
  tags?: string
  codec?: string
  bitrate?: number
  votes?: number
}

const COUNTRIES: Array<{ code: string; label: string }> = [
  { code: '', label: '热门' },
  { code: 'CN', label: '中国' },
  { code: 'US', label: '美国' },
  { code: 'GB', label: '英国' },
  { code: 'JP', label: '日本' },
  { code: 'KR', label: '韩国' },
  { code: 'FR', label: '法国' },
  { code: 'DE', label: '德国' },
  { code: 'RU', label: '俄罗斯' },
  { code: 'BR', label: '巴西' }
]

/** 依次尝试镜像，失败自动换一个 */
async function fetchStations(path: string): Promise<Station[]> {
  let lastErr: any
  for (const host of HOSTS) {
    try {
      const res = await fetch(host + path, { signal: AbortSignal.timeout(12000) })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const list = await res.json()
      if (Array.isArray(list)) return list
      throw new Error('返回格式异常')
    } catch (e) {
      lastErr = e
    }
  }
  throw new Error('电台服务连接失败：' + (lastErr?.message || '网络错误'))
}

export function RadioScreen() {
  const { toast } = useApp()
  const p = usePlayer()
  const [country, setCountry] = useState('')
  const [kw, setKw] = useState('')
  const [list, setList] = useState<Station[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const load = async (code = country, keyword = kw) => {
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({ limit: '40', hidebroken: 'true', order: 'clickcount', reverse: 'true' })
      if (keyword.trim()) params.set('name', keyword.trim())
      else if (code) params.set('countrycode', code)
      const data = await fetchStations('/json/stations/search?' + params.toString())
      setList(data.filter((s) => s.url_resolved || s.url))
    } catch (e: any) {
      setError(e?.message || '加载失败')
      setList([])
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load('', '')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const play = (s: Station) => {
    // 不少电台只提供 http 流；APK 已允许混合内容，保留原协议兼容性最好
    const url = s.url_resolved || s.url || ''
    if (!url) return toast('这个电台没有可用的播放地址')
    const track: Track = {
      id: -Math.abs(hash(s.stationuuid)),
      name: s.name || '未命名电台',
      artists: [{ name: s.country || '全球电台' }],
      album: { id: 0, name: s.tags ? s.tags.split(',').slice(0, 2).join(' / ') : '', picUrl: s.favicon || '' },
      duration: 0,
      streamUrl: url
    }
    p.playQueue([track], 0)
    toast('正在收听：' + track.name)
  }

  const currentName = p.current?.name
  const items = useMemo(() => list.slice(0, 60), [list])

  return (
    <div className="screen-inner">
      <header className="page-head compact">
        <h1>全球电台</h1>
        <button className="icon-btn ghost" onClick={() => load()} aria-label="刷新">
          <IconRefresh size={18} />
        </button>
      </header>

      <form
        className="search-bar"
        onSubmit={(e) => {
          e.preventDefault()
          load(country, kw)
        }}
      >
        <IconSearch size={18} />
        <input
          value={kw}
          onChange={(e) => setKw(e.target.value)}
          placeholder="搜索电台名称，如 jazz / news"
          inputMode="search"
        />
      </form>

      <div className="radio-countries">
        {COUNTRIES.map((c) => (
          <button
            key={c.code}
            className={`radio-chip ${country === c.code && !kw ? 'on' : ''}`}
            onClick={() => {
              setKw('')
              setCountry(c.code)
              load(c.code, '')
            }}
          >
            {c.label}
          </button>
        ))}
      </div>

      {loading && <Loading text="正在获取电台…" />}
      {error && <ErrorBox message={error} onRetry={() => load()} />}
      {!loading && !error && items.length === 0 && (
        <Empty title="没有找到电台" hint="换个国家或关键词试试" />
      )}

      <div className="radio-list">
        {items.map((s) => (
          <button
            key={s.stationuuid}
            className={`radio-item ${currentName === s.name ? 'active' : ''}`}
            onClick={() => play(s)}
          >
            <span className="radio-logo">
              {s.favicon ? (
                <NetImg src={s.favicon} alt={s.name} />
              ) : (
                <span className="radio-logo-fallback">FM</span>
              )}
            </span>
            <span className="radio-main">
              <span className="radio-name">{s.name}</span>
              <span className="radio-sub">
                {[s.country, s.codec, s.bitrate ? s.bitrate + 'kbps' : ''].filter(Boolean).join(' · ')}
              </span>
            </span>
            <span className="radio-play">▶</span>
          </button>
        ))}
      </div>
    </div>
  )
}

function hash(s: string): number {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return h
}
