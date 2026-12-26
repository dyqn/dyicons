import type { IconEntry, SetSummary } from './types'

/** 首页 / 全部图标库页共用的卡片模型：同一 family 的多个样式合并成一张卡 */
export interface SetCard {
  key: string
  name: string
  prefix: string
  link: string
  total: number
  license: string
  samples: IconEntry[]
  width: number
  height: number
  styles: Array<{ slug: string, label: string, labelEn?: string }>
  categories: number
}

/** 只读 L1 索引，不触发任何 L2/L3 请求；预览固定 8 枚（4×2） */
export function buildCards(sets: SetSummary[]): SetCard[] {
  const out: SetCard[] = []
  for (const set of sets) {
    const key = set.family ?? set.prefix
    let card = out.find(item => item.key === key)
    if (!card) {
      card = {
        key,
        name: set.familyName ?? set.name,
        prefix: set.family ?? set.prefix,
        link: `/set/${set.prefix}/`,
        total: 0,
        license: set.license.title,
        samples: set.samples.slice(0, 8),
        width: set.width,
        height: set.height,
        styles: [],
        categories: 0,
      }
      out.push(card)
    }
    card.total += set.total
    card.categories = Math.max(card.categories, set.categoryCount ?? 0)
    if (set.family && set.style) {
      // 家族卡默认进入第一个样式
      if (!card.styles.length)
        card.link = `/set/${set.family}/${set.style.slug}/`
      card.styles.push({ slug: set.style.slug, label: set.style.label, labelEn: set.style.labelEn })
    }
  }
  return out
}
