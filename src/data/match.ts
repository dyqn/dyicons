/**
 * 搜索匹配（纯函数，不依赖网络/构建产物），供浏览器端与构建期校验脚本共用。
 * 字段来源：zh / en 标签、别名、语义文件名、改名前文件名；中英文站点分别优先本语言字段。
 */
import type { Locale } from '../i18n/messages'
import type { IconLabel } from './types'
import { labelText } from './labels'

export interface SearchHit {
  name: string
  prefix: string
  setName: string
  /** 语义标签（构建期从 _labels.json 并入 L2） */
  label?: IconLabel
  /** 家族信息：同家族的多个样式会聚合成一条结果 */
  family?: string
  familyName?: string
  styleSlug?: string
  styleLabel?: string
  /** 样式英文展示名；英文站优先使用 */
  styleLabelEn?: string
}

/** 模糊子序列：限制在单个词内且跨度不能过大，避免 santa 命中 shapepillhorizontal 这类噪声 */
function fuzzyScore(text: string, q: string) {
  if (q.length < 3)
    return -1
  const maxSpan = q.length + Math.max(2, Math.ceil(q.length / 2))
  for (const word of text.split(/[^a-z0-9\u3400-\u9fff]+/).filter(Boolean)) {
    let i = 0
    let start = -1
    for (let j = 0; j < word.length && i < q.length; j++) {
      if (word[j] !== q[i])
        continue
      if (i === 0)
        start = j
      i++
      if (i === q.length)
        return j - start + 1 <= maxSpan ? 20 : -1
    }
  }
  return -1
}

const CJK_RE = /[\u3400-\u9fff]/

/** 单字段评分：完全匹配 > 前缀 > 包含（越靠前越高） > 多词全含 > 模糊子序列 */
function fieldScore(text: string | undefined, q: string) {
  if (!text)
    return -1
  const t = text.toLowerCase()
  if (t === q)
    return 100
  if (t.startsWith(q))
    return 80
  const at = t.indexOf(q)
  if (at >= 0)
    return 64 - Math.min(at, 24)
  const words = q.split(/\s+/).filter(Boolean)
  if (words.length > 1 && words.every(w => t.includes(w)))
    return 52
  if (fuzzyScore(t, q) >= 0)
    return 20
  return -1
}

/** 命中加分：中文查询优先中文标签、拉丁查询优先英文/文件名；同语言站点再叠加优先 */
function bonusFor(text: string, q: string, locale: Locale) {
  const cjkQuery = CJK_RE.test(q)
  const cjkText = CJK_RE.test(text)
  let bonus = cjkQuery === cjkText ? 10 : 0
  if (locale === 'zh' && cjkText)
    bonus += 4
  if (locale === 'en' && !cjkText)
    bonus += 4
  return bonus
}

function scoreOf(hit: SearchHit, q: string, locale: Locale) {
  const fields = [
    hit.label?.zh,
    hit.label?.en,
    hit.name,
    hit.label?.original,
    ...(hit.label?.aliases ?? []),
  ]
  let best = -1
  for (const text of fields) {
    if (!text)
      continue
    const base = fieldScore(text, q)
    if (base < 0)
      continue
    best = Math.max(best, base + bonusFor(text, q, locale))
  }
  if (best < 0 && hit.setName.toLowerCase().includes(q))
    best = 10
  return best
}

export function matchHits(hits: SearchHit[], query: string, limit = 30, locale: Locale = 'zh') {
  const q = query.trim().toLowerCase()
  if (!q)
    return { results: [] as SearchHit[], total: 0 }

  const scored: Array<{ hit: SearchHit, score: number }> = []
  for (const hit of hits) {
    const score = scoreOf(hit, q, locale)
    if (score >= 0)
      scored.push({ hit, score })
  }

  scored.sort((a, b) =>
    b.score - a.score
    || a.hit.name.length - b.hit.name.length
    || a.hit.name.localeCompare(b.hit.name))

  return { results: scored.slice(0, limit).map(item => item.hit), total: scored.length }
}

/** 跨样式聚合后的一条结果：同名图标在家族内多个样式里只占一条 */
export interface SearchGroup {
  key: string
  name: string
  /** 当前语言下的展示名（zh / en，缺失时回退文件名） */
  label: string
  /** 家族名（无家族时为套名） */
  setName: string
  variants: SearchHit[]
}

/**
 * 按「家族 + 图标名」聚合匹配结果。
 * 没有 family 的普通套按 prefix 区分，等价于不聚合。
 */
export function matchGroups(hits: SearchHit[], query: string, limit = 24, locale: Locale = 'zh') {
  const q = query.trim().toLowerCase()
  if (!q)
    return { groups: [] as SearchGroup[], total: 0 }

  const map = new Map<string, { group: SearchGroup, score: number }>()
  for (const hit of hits) {
    const score = scoreOf(hit, q, locale)
    if (score < 0)
      continue
    const key = `${hit.family ?? hit.prefix}::${hit.name}`
    const existing = map.get(key)
    if (existing) {
      existing.group.variants.push(hit)
      existing.score = Math.max(existing.score, score)
      continue
    }
    map.set(key, {
      score,
      group: {
        key,
        name: hit.name,
        label: labelText(hit.label, hit.name, locale),
        setName: hit.familyName ?? hit.setName,
        variants: [hit],
      },
    })
  }

  const all = [...map.values()].sort((a, b) =>
    b.score - a.score
    || a.group.label.length - b.group.label.length
    || a.group.label.localeCompare(b.group.label))

  return { groups: all.slice(0, limit).map(item => item.group), total: all.length }
}

/** 结果对应的规范路径（带尾斜杠，命中预渲染文件）：家族套用 /set/<family>/<style>/，普通套用 /set/<prefix>/ */
export function pathOfHit(hit: SearchHit) {
  return hit.family && hit.styleSlug
    ? `/set/${hit.family}/${hit.styleSlug}/`
    : `/set/${hit.prefix}/`
}
