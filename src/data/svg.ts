import type { IconEntry, License } from './types'

interface Defaults {
  width: number
  height: number
}

function dims(icon: IconEntry, defaults: Defaults) {
  const width = icon.width ?? defaults.width
  const height = icon.height ?? defaults.height
  const left = icon.left ?? 0
  const top = icon.top ?? 0
  return { left, top, width, height }
}

export function viewBoxOf(icon: IconEntry, defaults: Defaults) {
  const d = dims(icon, defaults)
  return `${d.left} ${d.top} ${d.width} ${d.height}`
}

export function licenseComment(setName: string, license: License, author?: { name: string }) {
  const parts = [`Icon from ${setName}`]
  if (author?.name)
    parts.push(`by ${author.name}`)
  if (license.title && license.title !== 'unknown')
    parts.push(`- ${license.title}${license.url ? ` (${license.url})` : ''}`)
  return `<!-- ${parts.join(' ')} -->`
}

interface StrokeSegment {
  /** 数值之前的所有文本（含 stroke-width 与分隔符）；纯文本段只用到这一项 */
  text: string
  value?: number
  unit?: string
}

/** 解析缓存：body → 分段；同一枚图标反复渲染（网格 / 详情 / 导出）只解析一次 */
const strokeSegments = new Map<string, StrokeSegment[]>()
/** 缩放结果缓存：scale → (body → 结果)，只保留最近几档宽度 */
const strokeScaled = new Map<string, Map<string, string>>()
const STROKE_SCALE_CACHE = 8

function segmentsOf(body: string) {
  const cached = strokeSegments.get(body)
  if (cached)
    return cached
  const segments: StrokeSegment[] = []
  let last = 0
  for (const m of body.matchAll(/stroke-width(\s*[:=]\s*["']?\s*)([-+]?(?:\d*\.)?\d+)([a-z%]*)/gi)) {
    const value = m[2]
    const unit = m[3]
    const prefixLength = m[0].length - value.length - unit.length
    segments.push({ text: body.slice(last, m.index!) + m[0].slice(0, prefixLength), value: Number(value), unit })
    last = m.index! + m[0].length
  }
  if (last < body.length)
    segments.push({ text: body.slice(last) })
  // 极端情况下（用户长时间浏览大量图标）清一次缓存，避免无限增长
  if (strokeSegments.size > 4096)
    strokeSegments.clear()
  strokeSegments.set(body, segments)
  return segments
}

function strokeNumber(value: number) {
  return String(Math.round(value * 1000) / 1000)
}

/**
 * 按比例缩放 body 里每个 stroke-width（属性或内联样式都支持），保留原始单位。
 * 多宽度套用它逐元素等比缩放，保持粗细层次；详情 / 复制 / 下载也用它让导出一致。
 */
export function scaleStrokeWidths(body: string, scale: number) {
  if (!Number.isFinite(scale) || scale <= 0 || scale === 1)
    return body
  const key = strokeNumber(scale)
  let bucket = strokeScaled.get(key)
  if (!bucket) {
    bucket = new Map<string, string>()
    strokeScaled.set(key, bucket)
    if (strokeScaled.size > STROKE_SCALE_CACHE) {
      const oldest = strokeScaled.keys().next().value
      if (oldest !== undefined)
        strokeScaled.delete(oldest)
    }
  }
  const hit = bucket.get(body)
  if (hit !== undefined)
    return hit

  let out = ''
  for (const segment of segmentsOf(body)) {
    out += segment.value === undefined
      ? segment.text
      : segment.text + strokeNumber(segment.value * scale) + (segment.unit ?? '')
  }
  bucket.set(body, out)
  return out
}

/** 生成可复制/下载的完整 SVG 字符串 */
export function toSvg(
  icon: IconEntry,
  defaults: Defaults,
  opts: { size?: string | number, color?: string, comment?: string, strokeScale?: number } = {},
) {
  const d = dims(icon, defaults)
  const size = opts.size ?? '1em'
  const painted = opts.color ? icon.body.replaceAll('currentColor', opts.color) : icon.body
  const body = opts.strokeScale && opts.strokeScale !== 1 ? scaleStrokeWidths(painted, opts.strokeScale) : painted
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${d.left} ${d.top} ${d.width} ${d.height}">`
    + (opts.comment ? opts.comment : '')
    + body
    + '</svg>'
}

export async function copyText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text)
    return
  }
  const el = document.createElement('textarea')
  el.value = text
  el.style.position = 'fixed'
  el.style.opacity = '0'
  document.body.appendChild(el)
  el.select()
  document.execCommand('copy')
  document.body.removeChild(el)
}

export function downloadSvg(fileName: string, svg: string) {
  const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
