export interface License {
  title: string
  spdx?: string
  url?: string
}

export interface Author {
  name: string
  url?: string
}

/** 家族套里的样式引用（如 Omnis 的 线形/面形/双色） */
export interface StyleRef {
  slug: string
  label: string
  /** 英文展示名（样式映射分语言的产物）；缺省时英文站按 label 显示 */
  labelEn?: string
  order: number
}

/** 套内分类：图标名数组与 meta.names 同源 */
export interface CategoryGroup {
  name: string
  /** 英文展示名（分类映射分语言的产物）；缺省时按 name 显示 */
  nameEn?: string
  slug: string
  icons: string[]
}

export interface IconEntry {
  name: string
  body: string
  width?: number
  height?: number
  left?: number
  top?: number
  /** 构建期标记：该图标实际生效的描边宽度集合（无描边时不出现） */
  sw?: number[]
}

/** 套级描边标记：前端据此决定是否显示「描边」控件以及用哪种缩放策略 */
export interface StrokeInfo {
  /** 全套所有描边元素的原始宽度（去重升序） */
  widths: number[]
  /** single：全套统一宽度，可用一个 CSS 变量覆盖；multi：逐元素等比缩放 */
  mode: 'single' | 'multi'
}

/** 图标语义标签：中文站显示 zh、英文站显示 en，缺失时回退文件名 */
export interface IconLabel {
  zh?: string
  en?: string
  /** 中英文别名与常见同义词，只参与搜索 */
  aliases?: string[]
  /** 改名前文件名，搜索仍可命中旧名 */
  original?: string
}

export interface SetSummary {
  prefix: string
  name: string
  total: number
  category?: string
  license: License
  author?: Author
  width: number
  height: number
  /** 家族 id（同一家族的多个样式套共享，如 omnis） */
  family?: string
  familyName?: string
  style?: StyleRef
  /** 分类数量（只有分类模式的套才有），首页卡片用它在不加载 meta 时显示「N 个分类」 */
  categoryCount?: number
  /** 描边标记：只有描边型套才有 */
  stroke?: StrokeInfo
  samples: IconEntry[]
  meta: string
}

export interface IndexFile {
  schemaVersion: number
  buildId: string
  sets: SetSummary[]
}

export interface ChunkRef {
  file: string
  from: number
  to: number
  count: number
}

export interface SetMeta {
  prefix: string
  name: string
  total: number
  category?: string
  license: License
  author?: Author
  width: number
  height: number
  family?: string
  familyName?: string
  style?: StyleRef
  /** 描边标记：只有描边型套才有 */
  stroke?: StrokeInfo
  /** 按分类顺序分组后的图标名；无分类的套不出现 */
  categories?: CategoryGroup[]
  names: string[]
  /** 图标名 → 语义标签；没有标签文件的套不出现 */
  labels?: Record<string, IconLabel>
  chunks: ChunkRef[]
}

export interface ChunkFile {
  prefix: string
  width: number
  height: number
  icons: Record<string, Omit<IconEntry, 'name'>>
}
