import { createContext, useContext } from 'react'
import type { Profile, Track } from './api'

export type Tab = 'discover' | 'search' | 'radio' | 'mine'

export interface AppCtxValue {
  base: string
  changeBase: (b: string) => void
  tab: Tab
  setTab: (t: Tab) => void
  playlistId: number | null
  openPlaylist: (id: number, name?: string) => void
  closePlaylist: () => void
  toast: (msg: string) => void
  profile: Profile | null
  refreshProfile: () => void
  openLogin: () => void
  logout: () => void
  recent: Track[]
  refreshRecent: () => void
  playerOpen: boolean
  setPlayerOpen: (v: boolean) => void
}

export const AppCtx = createContext<AppCtxValue | null>(null)

export function useApp(): AppCtxValue {
  const v = useContext(AppCtx)
  if (!v) throw new Error('useApp must be used inside AppCtx')
  return v
}
