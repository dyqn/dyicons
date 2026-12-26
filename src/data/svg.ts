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

/** 生成可复制/下载的完整 SVG 字符串 */
export function toSvg(
  icon: IconEntry,
  defaults: Defaults,
  opts: { size?: string | number, color?: string, comment?: string } = {},
) {
  const d = dims(icon, defaults)
  const size = opts.size ?? '1em'
  const body = opts.color ? icon.body.replaceAll('currentColor', opts.color) : icon.body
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
