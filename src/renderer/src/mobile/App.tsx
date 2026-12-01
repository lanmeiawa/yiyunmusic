import { useCallback, useEffect, useRef, useState } from 'react'
import { api, getBase, loadRecent, pushRecent, saveAccountCookie, saveBase, type Profile, type Track } from './api'
import { AppCtx, type Tab } from './context'
import { PlayerProvider } from './player'
import { PlayerView, MiniPlayer } from './PlayerView'
import { DiscoverScreen, LoginScreen, MineScreen, PlaylistScreen, SearchScreen, SetupScreen } from './screens'
import { IconCompass, IconSearch, IconUser } from './ui'
import './mobile.css'

export default function App() {
  const [base, setBase] = useState(() => getBase())

  if (!base) {
    return (
      <SetupScreen
        onDone={(v) => {
          saveBase(v)
          setBase(v)
        }}
      />
    )
  }

  return (
    <Shell
      base={base}
      onBaseChange={(v) => {
        saveBase(v)
        setBase(v)
      }}
    />
  )
}

function Shell(props: { base: string; onBaseChange: (b: string) => void }) {
  const { base } = props
  const [tab, setTab] = useState<Tab>('discover')
  const [playlistId, setPlaylistId] = useState<number | null>(null)
  const [playerOpen, setPlayerOpen] = useState(false)
  const [toastMsg, setToastMsg] = useState('')
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loginOpen, setLoginOpen] = useState(false)
  const [recent, setRecent] = useState<Track[]>(() => loadRecent())
  const toastTimer = useRef<number | null>(null)

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    if (toastTimer.current) window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastMsg(''), 2400)
  }, [])

  const refreshProfile = useCallback(async () => {
    try {
      const res = await api<any>(base, 'login_status', {})
      let p = res?.data?.profile
      if (!p) {
        try {
          const acc = await api<any>(base, 'user_account', {})
          p = acc?.profile
        } catch {
          /* 复核失败按未登录处理 */
        }
      }
      setProfile(
        p
          ? { userId: p.userId, nickname: p.nickname, avatarUrl: p.avatarUrl, vipType: p.vipType ?? 0 }
          : null
      )
    } catch {
      /* 登录状态拉取失败不打扰用户，页面仍可浏览 */
    }
  }, [base])

  useEffect(() => {
    refreshProfile()
  }, [refreshProfile])

  const refreshRecent = useCallback(() => setRecent(loadRecent()), [])

  /** 退出登录：只清手机端 cookie，不影响电脑端 */
  const logout = useCallback(() => {
    saveAccountCookie('')
    setProfile(null)
    setRecent(loadRecent())
    toast('已退出登录')
  }, [toast])

  const openPlaylist = useCallback((id: number) => {
    setPlaylistId(id)
    window.scrollTo({ top: 0 })
  }, [])

  const closePlaylist = useCallback(() => setPlaylistId(null), [])

  const value = {
    base,
    changeBase: props.onBaseChange,
    tab,
    setTab: (t: Tab) => {
      setTab(t)
      setPlaylistId(null)
    },
    playlistId,
    openPlaylist,
    closePlaylist,
    toast,
    profile,
    refreshProfile,
    openLogin: () => setLoginOpen(true),
    logout,
    recent,
    refreshRecent,
    playerOpen,
    setPlayerOpen
  }

  const tabs: Array<{ id: Tab; label: string; icon: JSX.Element }> = [
    { id: 'discover', label: '发现', icon: <IconCompass size={22} /> },
    { id: 'search', label: '搜索', icon: <IconSearch size={22} /> },
    { id: 'mine', label: '我的', icon: <IconUser size={22} /> }
  ]

  return (
    <AppCtx.Provider value={value}>
      <PlayerProvider
        base={base}
        onPlayTrack={(t) => setRecent(pushRecent(t))}
      >
        <div className="app">
          <main className={`app-main ${playlistId ? 'sub-page' : ''}`}>
            {playlistId ? (
              <PlaylistScreen />
            ) : tab === 'discover' ? (
              <DiscoverScreen />
            ) : tab === 'search' ? (
              <SearchScreen />
            ) : (
              <MineScreen />
            )}
          </main>

          <MiniPlayer />

          <nav className="tabbar">
            {tabs.map((t) => (
              <button
                key={t.id}
                className={`tab-item ${tab === t.id && !playlistId ? 'active' : ''}`}
                onClick={() => value.setTab(t.id)}
              >
                <span className="tab-icon">{t.icon}</span>
                <span className="tab-label">{t.label}</span>
              </button>
            ))}
          </nav>
        </div>

        {loginOpen && <LoginScreen onClose={() => setLoginOpen(false)} />}
        {playerOpen && <PlayerView />}
        {toastMsg && <div className="toast">{toastMsg}</div>}
      </PlayerProvider>
    </AppCtx.Provider>
  )
}
