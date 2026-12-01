import { useEffect, useMemo, useRef, useState } from 'react'
import {
  api,
  DEFAULT_BASE,
  coverUrl,
  loadHistory,
  loadRecent,
  pushHistory,
  saveBase,
  ping,
  type Playlist,
  type Track,
  artistText,
  clearRecent,
  clearHistory,
  qrKey,
  qrImage,
  qrCheck,
  saveAccountCookie
} from './api'
import { useApp } from './context'
import { usePlayer } from './player'
import {
  Empty,
  ErrorBox,
  IconBack,
  IconMusic,
  IconPlay,
  IconRefresh,
  IconSearch,
  IconTrash,
  Loading,
  NetImg,
  SectionTitle
} from './ui'
import { formatTime } from '../utils/lrc'

/* ============================================================
 * 设置接口地址（首次启动 / 我的页里更换）
 * ============================================================ */
export function SetupForm(props: {
  initial?: string
  submitLabel?: string
  onSave: (base: string) => void
  onCancel?: () => void
}) {
  const [addr, setAddr] = useState(props.initial || DEFAULT_BASE)
  const [testing, setTesting] = useState(false)
  const [ok, setOk] = useState(false)
  const [msg, setMsg] = useState('')
  const [error, setError] = useState('')

  const test = async () => {
    setTesting(true)
    setOk(false)
    setMsg('')
    setError('')
    try {
      const r = await ping(addr)
      setOk(true)
      setMsg(`连接成功 · yiyunmusic ${r.version || ''}`)
    } catch (e: any) {
      setError(e?.message || '连接失败')
    } finally {
      setTesting(false)
    }
  }

  const save = () => {
    if (!addr.trim()) {
      setError('请输入电脑端的接口地址')
      return
    }
    props.onSave(saveBase(addr))
  }

  return (
    <div className="setup-form">
      <label className="field-label" htmlFor="api-addr">
        电脑端接口地址
      </label>
      <input
        id="api-addr"
        className="setup-input"
        value={addr}
        inputMode="url"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder="http://192.168.1.10:31900"
        onChange={(e) => {
          setAddr(e.target.value)
          setOk(false)
          setMsg('')
          setError('')
        }}
      />
      <p className="field-hint">
        在电脑上打开 yiyunmusic，程序会自动在局域网开启接口（端口 31900）。手机与电脑连同一个 Wi-Fi 即可。
      </p>

      {msg && <p className="form-ok">✓ {msg}</p>}
      {error && <p className="form-err">{error}</p>}

      <div className="setup-actions">
        <button className="ghost-btn setup-test" onClick={test} disabled={testing}>
          {testing ? '测试中…' : '测试连接'}
        </button>
        <button className="primary-btn setup-save" onClick={save}>
          {props.submitLabel || '保存并进入'}
        </button>
      </div>
      {props.onCancel && (
        <button className="text-btn" onClick={props.onCancel}>
          取消
        </button>
      )}
    </div>
  )
}

export function SetupScreen(props: { onDone: (base: string) => void }) {
  return (
    <div className="setup-screen">
      <div className="setup-logo">
        <IconMusic size={34} />
      </div>
      <h1>yiyunmusic</h1>
      <p className="setup-sub">手机端 · 与电脑端同步登录状态与曲库</p>
      <div className="setup-card">
        <SetupForm submitLabel="保存并进入" onSave={props.onDone} />
      </div>
      <p className="setup-foot">
        提示：电脑端设置里可以看到当前局域网地址；若手机连不上，请检查防火墙是否放行 31900 端口。
      </p>
    </div>
  )
}

/* ============================================================
 * 通用曲目行
 * ============================================================ */
export function TrackRow(props: {
  track: Track
  index: number
  onPlay: () => void
  active?: boolean
  playing?: boolean
  showCover?: boolean
}) {
  const { track, index, active, playing } = props
  return (
    <button className={`track-row ${active ? 'active' : ''}`} onClick={props.onPlay}>
      <span className="track-index">
        {active && playing ? <span className="playing-bars"><i /><i /><i /></span> : String(index + 1).padStart(2, '0')}
      </span>
      {props.showCover !== false && (
        <span className="track-cover">
          <NetImg src={coverUrl(track.album?.picUrl, 100)} alt={track.name} />
        </span>
      )}
      <span className="track-main">
        <span className="track-name">
          {track.name}
          {track.alias?.[0] ? <em>（{track.alias[0]}）</em> : null}
        </span>
        <span className="track-sub">{artistText(track)}</span>
      </span>
      <span className="track-time">{formatTime(track.duration / 1000)}</span>
    </button>
  )
}

/* ============================================================
 * 发现
 * ============================================================ */
export function DiscoverScreen() {
  const { base, openPlaylist, toast } = useApp()
  const { playQueue } = usePlayer()
  const [daily, setDaily] = useState<Track[]>([])
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    setLoading(true)
    setError('')
    const [rec, per] = await Promise.allSettled([
      api<any>(base, 'recommend_songs', {}),
      api<any>(base, 'personalized', { limit: 12 })
    ])
    if (rec.status === 'fulfilled') {
      const list = rec.value?.data?.dailySongs || rec.value?.recommend || []
      setDaily(list.map((s: any) => ({ ...s })))
    }
    if (per.status === 'fulfilled') {
      const list = per.value?.result || []
      setPlaylists(
        list.map((p: any) => ({
          id: p.id,
          name: p.name,
          coverImgUrl: p.picUrl || p.coverImgUrl,
          trackCount: p.trackCount || p.size || 0,
          playCount: p.playCount || 0,
          creator: p.creator
        }))
      )
    }
    if (rec.status === 'rejected' && per.status === 'rejected') {
      setError((rec.reason as any)?.message || '推荐加载失败，请检查电脑端接口')
    }
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base])

  const hour = new Date().getHours()
  const greeting = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好'
  const dailyTracks = useMemo(
    () =>
      daily.map((s: any) => ({
        id: s.id,
        name: s.name,
        artists: (s.ar || s.artists || []).map((a: any) => ({ id: a.id, name: a.name })),
        album: {
          id: (s.al || s.album)?.id || 0,
          name: (s.al || s.album)?.name || '',
          picUrl: (s.al || s.album)?.picUrl || ''
        },
        duration: s.dt || s.duration || 0,
        fee: s.fee,
        alias: s.alia || s.alias
      })),
    [daily]
  )

  return (
    <div className="screen-inner">
      <header className="page-head">
        <p className="page-greeting">{greeting}，欢迎回来</p>
        <h1>发现音乐</h1>
        <p className="page-sub">推荐来自电脑端的账号，登录一次两边通用</p>
      </header>

      {error && <ErrorBox message={error} onRetry={load} />}

      <button
        className="daily-card"
        onClick={() => {
          if (!dailyTracks.length) {
            toast('每日推荐还没准备好，稍后再试')
            return
          }
          playQueue(dailyTracks, 0)
          toast(`开始播放每日推荐（${dailyTracks.length} 首）`)
        }}
      >
        <span className="daily-glow" />
        <span className="daily-icon">📅</span>
        <span className="daily-text">
          <b>每日推荐</b>
          <i>{loading ? '正在为你挑选…' : `根据你的口味生成 · ${dailyTracks.length || 30} 首`}</i>
        </span>
        <span className="daily-play">
          <IconPlay size={20} />
        </span>
      </button>

      <SectionTitle title="推荐歌单" sub="点开即可查看曲目" />

      {loading && !playlists.length ? (
        <div className="grid-cards">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="pl-card skeleton">
              <div className="pl-cover" />
              <div className="sk-line" />
              <div className="sk-line short" />
            </div>
          ))}
        </div>
      ) : playlists.length === 0 ? (
        <Empty title="暂无推荐歌单" hint="电脑端登录后可获得更准确的推荐" action={<button className="ghost-btn" onClick={load}><IconRefresh size={16} /> 刷新</button>} />
      ) : (
        <div className="grid-cards">
          {playlists.map((pl) => (
            <button key={pl.id} className="pl-card" onClick={() => openPlaylist(pl.id, pl.name)}>
              <div className="pl-cover">
                <NetImg src={coverUrl(pl.coverImgUrl, 400)} alt={pl.name} />
                <span className="pl-count">▶ {playCountText(pl.playCount)}</span>
              </div>
              <span className="pl-name">{pl.name}</span>
              <span className="pl-meta">{pl.trackCount ? `${pl.trackCount} 首` : '歌单'}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function playCountText(n?: number): string {
  if (!n) return '0'
  if (n >= 100000000) return `${(n / 100000000).toFixed(1)}亿`
  if (n >= 10000) return `${(n / 10000).toFixed(1)}万`
  return String(n)
}

/* ============================================================
 * 搜索
 * ============================================================ */
export function SearchScreen() {
  const { base, openPlaylist, toast } = useApp()
  const { playQueue, current, playing } = usePlayer()
  const [kw, setKw] = useState('')
  const [songs, setSongs] = useState<Track[]>([])
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [hot, setHot] = useState<string[]>([])
  const [history, setHistory] = useState<string[]>(loadHistory())
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [searched, setSearched] = useState(false)
  const [lastKw, setLastKw] = useState('')

  useEffect(() => {
    api<any>(base, 'search_hot_detail', {})
      .then((r) => {
        const list = (r?.data || []).map((x: any) => x?.first || x?.keyword).filter(Boolean)
        setHot(list.slice(0, 10))
      })
      .catch(() => setHot([]))
  }, [base])

  const doSearch = async (input?: string) => {
    const q = (input ?? kw).trim()
    if (!q) return
    setKw(q)
    setLastKw(q)
    setSearched(true)
    setLoading(true)
    setError('')
    setHistory(pushHistory(q))
    const [songRes, plRes] = await Promise.allSettled([
      api<any>(base, 'cloudsearch', { keywords: q, type: 1, limit: 30, offset: 0 }),
      api<any>(base, 'cloudsearch', { keywords: q, type: 1000, limit: 9, offset: 0 })
    ])
    if (songRes.status === 'fulfilled') {
      const raw = songRes.value?.result?.songs || []
      setSongs(
        raw.map((s: any) => ({
          id: s.id,
          name: s.name,
          artists: (s.ar || s.artists || []).map((a: any) => ({ id: a.id, name: a.name })),
          album: {
            id: (s.al || s.album)?.id || 0,
            name: (s.al || s.album)?.name || '',
            picUrl: (s.al || s.album)?.picUrl || ''
          },
          duration: s.dt || s.duration || 0,
          fee: s.fee,
          alias: s.alia || s.alias
        }))
      )
    } else {
      setSongs([])
    }
    if (plRes.status === 'fulfilled') {
      setPlaylists(
        (plRes.value?.result?.playlists || []).map((p: any) => ({
          id: p.id,
          name: p.name,
          coverImgUrl: p.coverImgUrl,
          trackCount: p.trackCount,
          playCount: p.playCount,
          creator: p.creator
        }))
      )
    } else {
      setPlaylists([])
    }
    if (songRes.status === 'rejected' && plRes.status === 'rejected') {
      setError((songRes.reason as any)?.message || '搜索失败，请检查电脑端接口')
    }
    setLoading(false)
  }

  return (
    <div className="screen-inner">
      <header className="page-head compact">
        <h1>搜索</h1>
      </header>

      <form
        className="search-bar"
        onSubmit={(e) => {
          e.preventDefault()
          doSearch()
        }}
      >
        <IconSearch size={18} />
        <input
          className="search-input"
          value={kw}
          placeholder="搜索歌曲、歌手、歌单"
          onChange={(e) => setKw(e.target.value)}
          enterKeyHint="search"
        />
        {kw && (
          <button
            type="button"
            className="search-clear"
            onClick={() => {
              setKw('')
              setSongs([])
              setPlaylists([])
              setSearched(false)
            }}
          >
            ×
          </button>
        )}
        <button type="submit" className="search-go">
          搜索
        </button>
      </form>

      {!searched && (
        <>
          {history.length > 0 && (
            <section className="chip-section">
              <div className="chip-head">
                <h3>搜索历史</h3>
                <button
                  className="text-btn"
                  onClick={() => {
                    clearHistory()
                    setHistory([])
                  }}
                >
                  清空
                </button>
              </div>
              <div className="chips">
                {history.map((h) => (
                  <button key={h} className="chip" onClick={() => doSearch(h)}>
                    {h}
                  </button>
                ))}
              </div>
            </section>
          )}
          {hot.length > 0 && (
            <section className="chip-section">
              <div className="chip-head">
                <h3>热搜</h3>
              </div>
              <div className="chips">
                {hot.map((h, i) => (
                  <button key={`${h}-${i}`} className="chip hot" onClick={() => doSearch(h)}>
                    <em>{i + 1}</em>
                    {h}
                  </button>
                ))}
              </div>
            </section>
          )}
          {!history.length && !hot.length && (
            <Empty icon={<IconSearch size={28} />} title="想听点什么？" hint="输入歌名或歌手，回车即可搜索" />
          )}
        </>
      )}

      {loading && <Loading text="正在搜索…" />}
      {error && <ErrorBox message={error} onRetry={() => doSearch(lastKw)} />}

      {!loading && searched && !error && songs.length === 0 && playlists.length === 0 && (
        <Empty
          title="没有找到相关结果"
          hint={`“${lastKw}” 暂时搜不到，换个关键词试试`}
        />
      )}

      {!loading && songs.length > 0 && (
        <section className="result-section">
          <SectionTitle title="单曲" sub={`${songs.length} 个结果`} />
          <div className="track-list">
            {songs.map((t, i) => (
              <TrackRow
                key={t.id}
                track={t}
                index={i}
                active={current?.id === t.id}
                playing={playing}
                onPlay={() => {
                  playQueue(songs, i)
                  toast(`正在播放：${t.name}`)
                }}
              />
            ))}
          </div>
        </section>
      )}

      {!loading && playlists.length > 0 && (
        <section className="result-section">
          <SectionTitle title="歌单" />
          <div className="grid-cards">
            {playlists.map((pl) => (
              <button key={pl.id} className="pl-card" onClick={() => openPlaylist(pl.id, pl.name)}>
                <div className="pl-cover">
                  <NetImg src={coverUrl(pl.coverImgUrl, 400)} alt={pl.name} />
                </div>
                <span className="pl-name">{pl.name}</span>
                <span className="pl-meta">{pl.trackCount ? `${pl.trackCount} 首` : '歌单'}</span>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}

/* ============================================================
 * 歌单详情
 * ============================================================ */
export function PlaylistScreen() {
  const { base, playlistId, closePlaylist, toast } = useApp()
  const { playQueue, current, playing } = usePlayer()
  const [tracks, setTracks] = useState<Track[]>([])
  const [name, setName] = useState('')
  const [cover, setCover] = useState('')
  const [desc, setDesc] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = async () => {
    if (!playlistId) return
    setLoading(true)
    setError('')
    try {
      const res = await api<any>(base, 'playlist_detail', { id: playlistId })
      const pl = res?.playlist || {}
      const raw = res?.songs || pl?.tracks || []
      setTracks(
        raw.map((s: any) => ({
          id: s.id,
          name: s.name,
          artists: (s.ar || s.artists || []).map((a: any) => ({ id: a.id, name: a.name })),
          album: {
            id: (s.al || s.album)?.id || 0,
            name: (s.al || s.album)?.name || '',
            picUrl: (s.al || s.album)?.picUrl || ''
          },
          duration: s.dt || s.duration || 0,
          fee: s.fee,
          alias: s.alia || s.alias
        }))
      )
      setName(pl.name || '歌单')
      setCover(pl.coverImgUrl || raw[0]?.al?.picUrl || '')
      setDesc(pl.description || '')
    } catch (e: any) {
      setError(e?.message || '歌单加载失败')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playlistId, base])

  if (loading) {
    return (
      <div className="screen-inner">
        <button className="back-btn" onClick={closePlaylist}>
          <IconBack size={20} /> 返回
        </button>
        <Loading text="正在打开歌单…" />
      </div>
    )
  }

  return (
    <div className="screen-inner">
      <button className="back-btn" onClick={closePlaylist}>
        <IconBack size={20} /> 返回
      </button>

      {error ? (
        <ErrorBox message={error} onRetry={load} />
      ) : (
        <>
          <div className="pl-header">
            <div className="pl-header-cover">
              <NetImg src={coverUrl(cover, 400)} alt={name} />
            </div>
            <div className="pl-header-info">
              <span className="pl-header-label">歌单</span>
              <h1>{name}</h1>
              <p>共 {tracks.length} 首</p>
              {desc && <p className="pl-desc">{desc}</p>}
            </div>
          </div>

          <div className="pl-actions">
            <button
              className="primary-btn pl-play-all"
              disabled={!tracks.length}
              onClick={() => {
                playQueue(tracks, 0)
                toast(`播放全部 · ${tracks.length} 首`)
              }}
            >
              <IconPlay size={18} /> 播放全部
            </button>
          </div>

          {tracks.length === 0 ? (
            <Empty title="这个歌单还没有歌曲" />
          ) : (
            <div className="track-list">
              {tracks.map((t, i) => (
                <TrackRow
                  key={`${t.id}-${i}`}
                  track={t}
                  index={i}
                  active={current?.id === t.id}
                  playing={playing}
                  onPlay={() => playQueue(tracks, i)}
                />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  )
}

/* ============================================================
 * 我的
 * ============================================================ */
/** 扫码登录：二维码由电脑端的接口桥生成，登录成功后 cookie 存在手机上 */
export function LoginScreen({ onClose }: { onClose: () => void }) {
  const { base, refreshProfile, toast } = useApp()
  const [img, setImg] = useState('')
  const [phase, setPhase] = useState<'loading' | 'waiting' | 'scanned' | 'expired' | 'error'>('loading')
  const [msg, setMsg] = useState('')
  const pollRef = useRef<number | null>(null)
  const aliveRef = useRef(true)

  const clearPoll = () => {
    if (pollRef.current) {
      window.clearInterval(pollRef.current)
      pollRef.current = null
    }
  }

  const start = async () => {
    clearPoll()
    setPhase('loading')
    setImg('')
    setMsg('')
    try {
      const key = await qrKey(base)
      if (!key) throw new Error('二维码生成失败，请稍后重试')
      const dataUrl = await qrImage(base, key)
      if (!aliveRef.current) return
      if (!dataUrl) throw new Error('二维码图片获取失败')
      setImg(dataUrl)
      setPhase('waiting')

      pollRef.current = window.setInterval(async () => {
        try {
          const res = await qrCheck(base, key)
          const code = Number(res?.code)
          if (!aliveRef.current) return
          if (code === 800) {
            clearPoll()
            setPhase('expired')
          } else if (code === 802) {
            setPhase('scanned')
          } else if (code === 803) {
            clearPoll()
            // 关键：把手机自己的 cookie 留在本机
            saveAccountCookie(res?.cookie || '')
            await refreshProfile()
            toast('登录成功')
            onClose()
          }
        } catch {
          /* 单次轮询失败忽略，下一轮继续 */
        }
      }, 2200)
    } catch (e: any) {
      setPhase('error')
      setMsg(e?.message || '登录失败')
    }
  }

  useEffect(() => {
    aliveRef.current = true
    start()
    return () => {
      aliveRef.current = false
      clearPoll()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base])

  return (
    <div className="sheet-mask login-mask" onClick={onClose}>
      <div className="login-sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-handle" />
        <h2>扫码登录</h2>
        <p className="sheet-sub">用网易云音乐 App 扫描，登录态保存在这台手机上</p>

        <div className="qr-box">
          {img && phase !== 'expired' ? (
            <img src={img} alt="登录二维码" />
          ) : phase === 'loading' ? (
            <div className="qr-placeholder">二维码生成中…</div>
          ) : phase === 'error' ? (
            <div className="qr-placeholder">{msg || '生成失败'}</div>
          ) : (
            <div className="qr-placeholder">二维码已过期</div>
          )}
        </div>

        <div className="qr-status">
          {phase === 'waiting' && '等待扫码…'}
          {phase === 'scanned' && '已扫码，请在手机上确认登录'}
          {phase === 'expired' && '二维码 3 分钟内有效，请刷新'}
          {phase === 'error' && '请检查与电脑端的连接后重试'}
        </div>

        <div className="login-actions">
          <button className="btn-ghost" onClick={start} disabled={phase === 'loading'}>
            刷新二维码
          </button>
          <button className="btn-primary" onClick={onClose}>稍后再说</button>
        </div>
      </div>
    </div>
  )
}

export function MineScreen() {
  const { base, profile, refreshProfile, recent, refreshRecent, openPlaylist, toast, changeBase, openLogin, logout } = useApp()
  const { playQueue, current, playing } = usePlayer()
  const [playlists, setPlaylists] = useState<Playlist[]>([])
  const [editing, setEditing] = useState(false)
  const [loadingPl, setLoadingPl] = useState(false)

  useEffect(() => {
    if (!profile?.userId) {
      setPlaylists([])
      return
    }
    setLoadingPl(true)
    api<any>(base, 'user_playlist', { uid: profile.userId, limit: 12 })
      .then((res) => {
        setPlaylists(
          (res?.playlist || []).map((p: any) => ({
            id: p.id,
            name: p.name,
            coverImgUrl: p.coverImgUrl,
            trackCount: p.trackCount,
            specialType: p.specialType
          }))
        )
      })
      .catch(() => setPlaylists([]))
      .finally(() => setLoadingPl(false))
  }, [base, profile?.userId])

  return (
    <div className="screen-inner">
      <header className="page-head compact">
        <h1>我的</h1>
      </header>

      <div className="profile-card">
        <div className="profile-avatar">
          <NetImg src={coverUrl(profile?.avatarUrl, 160)} alt={profile?.nickname || '未登录'} round />
        </div>
        <div className="profile-info">
          <div className="profile-name">
            {profile?.nickname || '未登录'}
            {!!profile?.vipType && <span className="vip-badge">VIP</span>}
          </div>
          <div className="sync-badge">
            <span className="dot" />
            {profile ? `手机独立登录 · ID ${profile.userId}` : '未登录 · 登录后同步个人歌单'}
          </div>
        </div>
        {profile ? (
          <div className="profile-actions">
            <button className="icon-btn" onClick={refreshProfile} title="刷新资料">
              <IconRefresh size={18} />
            </button>
            <button className="text-btn danger" onClick={logout}>退出</button>
          </div>
        ) : (
          <button className="text-btn" onClick={openLogin}>登录</button>
        )}
      </div>

      {!profile && (
        <div className="login-hint login-hint-action">
          <div>还没登录。登录后可同步自己的歌单与收藏，登录态只保存在这台手机上。</div>
          <button className="btn-primary small" onClick={openLogin}>扫码登录</button>
        </div>
      )}

      <div className="server-row">
        <div>
          <span className="server-label">接口地址</span>
          <code>{base}</code>
        </div>
        <button className="text-btn" onClick={() => setEditing(true)}>
          更换
        </button>
      </div>

      {editing && (
        <div className="sheet-mask" onClick={() => setEditing(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-handle" />
            <h2>更换接口地址</h2>
            <p className="sheet-sub">电脑端换网络后，IP 可能会变</p>
            <SetupForm
              initial={base}
              submitLabel="保存"
              onCancel={() => setEditing(false)}
              onSave={(v) => {
                changeBase(v)
                setEditing(false)
                toast('接口地址已保存')
              }}
            />
          </div>
        </div>
      )}

      {profile && (
        <>
          <SectionTitle title="我的歌单" sub={loadingPl ? '加载中…' : `${playlists.length} 个`} />
          {playlists.length === 0 && !loadingPl ? (
            <Empty title="还没有歌单" hint="在电脑端创建的歌单会出现在这里" />
          ) : (
            <div className="h-scroll">
              {playlists.map((pl) => (
                <button key={pl.id} className="h-card" onClick={() => openPlaylist(pl.id, pl.name)}>
                  <div className="h-cover">
                    <NetImg src={coverUrl(pl.coverImgUrl, 300)} alt={pl.name} />
                  </div>
                  <span className="h-name">{pl.name}</span>
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <SectionTitle
        title="最近播放"
        sub={recent.length ? `${recent.length} 首` : '还没有播放记录'}
        extra={
          recent.length ? (
            <button
              className="text-btn"
              onClick={() => {
                clearRecent()
                refreshRecent()
              }}
            >
              <IconTrash size={15} /> 清空
            </button>
          ) : undefined
        }
      />

      {recent.length === 0 ? (
        <Empty icon={<IconMusic size={28} />} title="最近播放是空的" hint="随便点一首歌，这里就会留下记录" />
      ) : (
        <div className="track-list">
          {recent.map((t, i) => (
            <TrackRow
              key={`${t.id}-${i}`}
              track={t}
              index={i}
              active={current?.id === t.id}
              playing={playing}
              onPlay={() => playQueue(recent, i)}
            />
          ))}
        </div>
      )}
    </div>
  )
}

/* 供 App 使用：把统计信息放出来，避免重复请求 */
export function useLocalRecent() {
  const [recent, setRecent] = useState<Track[]>(() => loadRecent())
  return { recent, refresh: () => setRecent(loadRecent()) }
}
