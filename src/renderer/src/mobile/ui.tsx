import { useEffect, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'

/* ===== 图标 ===== */
interface IconProps {
  size?: number
}

const stroke = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.8,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
}

export function IconCompass({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </svg>
  )
}

export function IconSearch({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <circle cx="11" cy="11" r="7" />
      <path d="M16.5 16.5L21 21" />
    </svg>
  )
}

export function IconUser({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <circle cx="12" cy="8.5" r="3.8" />
      <path d="M4.5 20c.9-3.6 3.9-5.6 7.5-5.6s6.6 2 7.5 5.6" />
    </svg>
  )
}

export function IconPlay({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M8 5.2c0-.8.9-1.3 1.6-.9l9.2 6c.7.4.7 1.4 0 1.8l-9.2 6c-.7.4-1.6-.1-1.6-.9z" />
    </svg>
  )
}

export function IconPause({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <rect x="6.5" y="5" width="4" height="14" rx="1.6" />
      <rect x="13.5" y="5" width="4" height="14" rx="1.6" />
    </svg>
  )
}

export function IconNext({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M6 6.4c0-.8.9-1.3 1.6-.9l8 5.2c.6.4.6 1.3 0 1.7l-8 5.2c-.7.4-1.6-.1-1.6-.9z" />
      <rect x="16.6" y="5.6" width="2.6" height="12.8" rx="1.3" />
    </svg>
  )
}

export function IconPrev({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor">
      <path d="M18 6.4c0-.8-.9-1.3-1.6-.9l-8 5.2c-.6.4-.6 1.3 0 1.7l8 5.2c.7.4 1.6-.1 1.6-.9z" />
      <rect x="4.8" y="5.6" width="2.6" height="12.8" rx="1.3" />
    </svg>
  )
}

export function IconBack({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <path d="M14.5 5L8 12l6.5 7" />
    </svg>
  )
}

export function IconChevronDown({ size = 24 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <path d="M5.5 9.5L12 16l6.5-6.5" />
    </svg>
  )
}

export function IconMusic({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <path d="M9 18V6.4l10-2v11" />
      <circle cx="6.6" cy="18" r="2.6" />
      <circle cx="16.6" cy="15.4" r="2.6" />
    </svg>
  )
}

export function IconRefresh({ size = 20 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <path d="M20 12a8 8 0 1 1-2.5-5.8" />
      <path d="M20 4.5V10h-5.5" />
    </svg>
  )
}

export function IconTrash({ size = 18 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <path d="M4.5 6.5h15M9.5 6.5V4.8h5v1.7M7 6.5l.9 13h8.2l.9-13" />
    </svg>
  )
}

/* ===== 封面图（失败时降级为占位）===== */
export function NetImg(props: { src?: string; alt?: string; className?: string; style?: CSSProperties; round?: boolean }) {
  const [failed, setFailed] = useState(false)
  const { src, alt = '', className = '', style, round } = props
  // 列表复用组件时 src 会变，失败标记必须跟着重置，否则会一直显示占位图
  useEffect(() => setFailed(false), [src])
  if (!src || failed) {
    return (
      <div className={`img-fallback ${round ? 'round' : ''} ${className}`} style={style} aria-label={alt}>
        <IconMusic size={24} />
      </div>
    )
  }
  return (
    <img
      src={src}
      alt={alt}
      className={className}
      style={style}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
    />
  )
}

/* ===== 通用块 ===== */
export function Loading(props: { text?: string }) {
  return (
    <div className="loading-block">
      <span className="spinner" />
      <p>{props.text || '加载中…'}</p>
    </div>
  )
}

export function ErrorBox(props: { message: string; onRetry?: () => void }) {
  return (
    <div className="error-box">
      <p>{props.message}</p>
      {props.onRetry && (
        <button className="ghost-btn" onClick={props.onRetry}>
          <IconRefresh size={16} /> 重试
        </button>
      )}
    </div>
  )
}

export function Empty(props: { icon?: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="empty-block">
      <div className="empty-icon">{props.icon || <IconMusic size={30} />}</div>
      <h3>{props.title}</h3>
      {props.hint && <p>{props.hint}</p>}
      {props.action}
    </div>
  )
}

export function SectionTitle(props: { title: string; sub?: string; extra?: ReactNode }) {
  return (
    <div className="section-title">
      <div>
        <h2>{props.title}</h2>
        {props.sub && <p>{props.sub}</p>}
      </div>
      {props.extra}
    </div>
  )
}

export function IconRadio({ size = 22 }: IconProps) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...stroke}>
      <circle cx="12" cy="12" r="2.2" />
      <path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 15.8a5.4 5.4 0 0 0 0-7.6" />
      <path d="M5.2 5.2a9.6 9.6 0 0 0 0 13.6M18.8 18.8a9.6 9.6 0 0 0 0-13.6" />
    </svg>
  )
}
