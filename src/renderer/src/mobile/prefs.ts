/** 手机端偏好：音质、下载格式（存 localStorage） */

export type Quality = 'standard' | 'higher' | 'exhigh' | 'lossless'

export const QUALITIES: Array<{ key: Quality; label: string; note: string }> = [
  { key: 'standard', label: '标准', note: '128k' },
  { key: 'higher', label: '较高', note: '192k' },
  { key: 'exhigh', label: '极高', note: '320k' },
  { key: 'lossless', label: '无损', note: 'FLAC' }
]

const KEY_QUALITY = 'yiyun.mobile.quality'
const KEY_MP3 = 'yiyun.mobile.mp3only'

export function getQuality(): Quality {
  try {
    const v = localStorage.getItem(KEY_QUALITY) as Quality | null
    return QUALITIES.some((q) => q.key === v) ? (v as Quality) : 'exhigh'
  } catch {
    return 'exhigh'
  }
}

export function setQuality(q: Quality): void {
  try {
    localStorage.setItem(KEY_QUALITY, q)
  } catch {
    /* ignore */
  }
}

export function getMp3Only(): boolean {
  try {
    return localStorage.getItem(KEY_MP3) === '1'
  } catch {
    return false
  }
}

export function setMp3Only(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY_MP3, '1')
    else localStorage.removeItem(KEY_MP3)
  } catch {
    /* ignore */
  }
}

export function qualityLabel(q: Quality = getQuality()): string {
  return QUALITIES.find((x) => x.key === q)?.label || '极高'
}
