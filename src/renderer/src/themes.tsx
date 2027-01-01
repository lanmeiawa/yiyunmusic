import React from 'react'
import { IconSun, IconMoon, IconStar, IconPalette } from './components/IconsExtra'
import type { ThemeName } from './types'

/** 标题栏与设置页共用的主题选项，两处切换保持完全一致 */
export const THEME_OPTIONS: { key: ThemeName; label: string; desc: string; icon: React.ReactNode }[] = [
  { key: 'light', label: '明亮', desc: '简洁清爽', icon: <IconSun size={17} /> },
  { key: 'dark', label: '暗夜', desc: '深沉护眼', icon: <IconMoon size={17} /> },
  { key: 'mitia', label: '米提亚', desc: '原神二次元', icon: <IconStar size={17} /> },
  { key: 'custom', label: '自定义', desc: '上传你的背景图', icon: <IconPalette size={17} /> }
]
