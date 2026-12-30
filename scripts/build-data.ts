/**
 * 构建期数据管线：icons/ 下的 SVG 目录 -> public/data 三层结构
 *
 * 目录约定（两种都支持）：
 *   扁平套：icons/<套名>/<图标名>.svg                     → prefix = slug(套名)
 *   家族套：icons/<家族>/<样式>/<分类>/<图标名>.svg        → 每个样式一套，prefix = slug(家族-样式)
 *           家族根目录放 _set.json（name/family/license/author/styles/samples），
 *           分类取自分类目录名，样式展示文案取自 _set.json 的 styles[样式目录名].label。
 *
 * 分类展示名可用 _set.json 的 categoryLabels 覆盖（键为分类目录名，值为展示文案）：
 *   "categoryLabels": { "01-General": "通用" }
 *   // 分语言：中文用作中文站文案，英文用作英文站文案（缺省时英文取目录名派生文案）
 *   "categoryLabels": { "01-General": { "zh": "通用", "en": "General" } }
 *   slug 始终由目录名生成，改标签不影响 URL。
 *
 * 产物：
 *   public/data/version.json                 { buildId, index }
 *   public/data/index.<hash>.json            L1 套级索引（含样例图标、family/style）
 *   public/data/<prefix>/meta.<hash>.json    L2 每套 meta（图标名 + 分类 + 分片表）
 *   public/data/<prefix>/<from>-<to>.<hash>.json  L3 数据分片（图标 body）
 *
 * 只读取 icons/ 下的源文件，不做任何修改。
 */
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ICONS_DIR = path.join(ROOT, 'icons')
const OUT_DIR = path.join(ROOT, 'public', 'data')

const CHUNK_MAX_ICONS = 1300
const CHUNK_MAX_BYTES = 1.8 * 1024 * 1024
const SAMPLE_COUNT = 16

/** 根节点上需要保留的表现属性（其余如 xmlns/id/viewBox 会被丢弃或提升为根级默认值） */
const PRESENTATION_ATTRS = new Set([
  'fill', 'fill-rule', 'fill-opacity', 'stroke', 'stroke-width', 'stroke-linecap',
  'stroke-linejoin', 'stroke-miterlimit', 'stroke-dasharray', 'stroke-dashoffset',
  'stroke-opacity', 'opacity', 'color', 'clip-rule', 'paint-order', 'vector-effect',
])

/** 参与描边统计的可见图形元素 */
const STROKE_SHAPES = new Set(['path', 'rect', 'circle', 'ellipse', 'line', 'polyline', 'polygon', 'text', 'tspan'])
/** 子树不直接渲染，里面的描边不影响画面上看到的粗细 */
const STROKE_SKIP = new Set([
  'defs', 'mask', 'clipPath', 'symbol', 'pattern', 'marker', 'linearGradient', 'radialGradient', 'filter',
])

interface ParsedIcon {
  left: number
  top: number
  width: number
  height: number
  body: string
  /** 该图标实际生效的描边宽度（去重升序）；无有效描边时为空 */
  sw: number[]
}

/** 单个图标的语义标签（_labels.json 的一条） */
interface IconLabel {
  zh?: string
  en?: string
  aliases?: string[]
  /** 改名前文件名；用于搜索原文件名与回滚后仍能匹配标签 */
  original?: string
}

interface SetInfo {
  prefix: string
  name: string
  category?: string
  license: { title: string, spdx?: string, url?: string }
  author?: { name: string, url?: string }
  samples?: string[]
  family?: string
  familyName?: string
  style?: { slug: string, label: string, order: number }
}

/** 一个待构建的套：目录、图标来源（含分类）、元数据文件 */
interface SetDescriptor {
  dirName: string
  prefix: string
  sources: Array<{ file: string, category?: string }>
  categoryOrder: string[]
  /**
   * 分类目录名 → 展示文案，键必须与目录名一致；slug 仍由目录名生成。
   * 值可以是字符串（中文展示名，英文回落到目录名派生文案），
   * 也可以是 { zh, en } 对象（分语言映射，缺哪一门就回落到目录名）。
   */
  categoryLabels?: Record<string, string | { zh?: string, en?: string }>
  setFile?: string
  /** 语义标签文件（每套一个，与 _set.json 同目录） */
  labelsFile?: string
  familyFile?: string
  familyId?: string
  familyName?: string
  styleSlug?: string
  styleLabel?: string
  /** 样式英文展示名（_set.json styles[样式].labelEn），缺省时英文站回落到 styleLabel */
  styleLabelEn?: string
  styleName?: string
  styleOrder?: number
}

function sha1(text: string) {
  return createHash('sha1').update(text).digest('hex').slice(0, 8)
}

function toPrefix(dirName: string) {
  return dirName
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** 目录名 → 英文展示名：去掉序号前缀，短横线/下划线转空格，单词首字母大写 */
function humanizeCategory(dirName: string) {
  const text = dirName
    .replace(/^\d+[\s._-]*/, '')
    .replace(/[_-]+/g, ' ')
    .trim()
  return text.replace(/\b[a-z]/g, char => char.toUpperCase()) || dirName
}

/**
 * 分类目录名 → 某语言的展示文案。
 * categoryLabels 的值可以是字符串（中文展示名）或 { zh, en } 对象；缺失时中文用目录名、英文用目录名派生文案。
 */
function categoryLabel(d: SetDescriptor, dirName: string, locale: 'zh' | 'en') {
  const raw = d.categoryLabels?.[dirName]
  if (typeof raw === 'string')
    return locale === 'zh' && raw.trim() ? raw.trim() : humanizeCategory(dirName)
  if (raw && typeof raw === 'object') {
    const explicit = raw[locale]
    if (explicit?.trim())
      return explicit.trim()
  }
  return locale === 'zh' ? dirName : humanizeCategory(dirName)
}

function parseAttrs(text: string) {
  const attrs: Record<string, string> = {}
  for (const m of text.matchAll(/([:\w-]+)\s*=\s*"([^"]*)"/g))
    attrs[m[1]] = m[2]
  return attrs
}

function strokeVisible(value?: string) {
  if (value === undefined)
    return false
  const v = value.trim().toLowerCase()
  return v !== '' && v !== 'none' && v !== 'transparent'
}

/** stroke-width 取数值；带 px/pt 或无单位都按用户单位处理，其它单位视为无法识别 */
function strokeNumber(value?: string) {
  if (value === undefined)
    return undefined
  const m = value.trim().match(/^([-+]?(?:\d*\.)?\d+)\s*(px|pt)?$/i)
  if (!m)
    return undefined
  const n = Number(m[1])
  return Number.isFinite(n) ? n : undefined
}

/**
 * 从内联后的 body 收集「实际生效」的描边宽度。
 * 构建期 CSS 已内联成属性、根表现属性已下沉到 <g>，因此按标签栈继承 stroke / stroke-width 即可。
 * 必须存在显式 stroke-width（继承也算）：Sketch 导出常在 stroke="none" 的分组上写 stroke-width="1"，
 * 这种声明不产生描边，不应让整套被标记成描边型。
 */
function collectStrokeWidths(body: string) {
  const widths = new Set<number>()
  const stack: Array<{ stroke?: string, width?: number, explicit: boolean, skip: boolean }> = [
    { explicit: false, skip: false },
  ]
  for (const m of body.matchAll(/<(\/?)([A-Za-z][\w:-]*)((?:"[^"]*"|'[^']*'|[^>"'])*?)(\/?)>/g)) {
    const [, closing, tag, attrText, selfClose] = m
    if (closing) {
      if (stack.length > 1)
        stack.pop()
      continue
    }
    const attrs = parseAttrs(attrText)
    const style: Record<string, string> = {}
    for (const decl of (attrs.style ?? '').split(';')) {
      const i = decl.indexOf(':')
      if (i > 0)
        style[decl.slice(0, i).trim()] = decl.slice(i + 1).trim()
    }
    const parent = stack[stack.length - 1]
    const skip = parent.skip || STROKE_SKIP.has(tag)
    const ownWidth = strokeNumber(style['stroke-width'] ?? attrs['stroke-width'])
    const stroke = style.stroke ?? attrs.stroke ?? parent.stroke
    const width = ownWidth ?? parent.width
    const explicit = parent.explicit || ownWidth !== undefined
    if (!skip && STROKE_SHAPES.has(tag) && strokeVisible(stroke) && explicit && width !== undefined && width > 0)
      widths.add(width)
    if (!selfClose)
      stack.push({ stroke, width, explicit, skip })
  }
  return [...widths].sort((a, b) => a - b)
}

function parseSvg(raw: string, file: string): ParsedIcon {
  let src = raw
    .replace(/^\uFEFF/, '')
    .replace(/<\?xml[\s\S]*?\?>/gi, '')
    .replace(/<!DOCTYPE[\s\S]*?>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')

  const m = src.match(/<svg([^>]*)>([\s\S]*)<\/svg>/i)
  if (!m)
    throw new Error(`无法解析 <svg> 根节点：${file}`)

  const attrs = parseAttrs(m[1])
  let body = m[2]

  // 尺寸：viewBox 优先，其次 width/height
  let left = 0
  let top = 0
  let width = 0
  let height = 0
  if (attrs.viewBox) {
    const p = attrs.viewBox.trim().split(/[\s,]+/).map(Number)
    if (p.length === 4 && p.every(Number.isFinite))
      [left, top, width, height] = p
  }
  if (!width || !height) {
    width = Number.parseFloat(attrs.width) || 0
    height = Number.parseFloat(attrs.height) || 0
  }
  if (!width || !height)
    throw new Error(`缺少 viewBox / width / height：${file}`)

  // 把简单的 class 样式（.cls-1{fill:#252526;}）内联成属性，避免内联多枚图标时样式互相污染
  const classDecls = new Map<string, string>()
  body = body.replace(/<style[^>]*>([\s\S]*?)<\/style>/gi, (_all, css: string) => {
    for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
      const decls = rule[2].trim()
      for (const sel of rule[1].split(',')) {
        const s = sel.trim()
        if (!/^\.[A-Za-z0-9_-]+$/.test(s))
          continue
        const key = s.slice(1)
        const prev = classDecls.get(key)
        classDecls.set(key, prev ? `${prev};${decls}` : decls)
      }
    }
    return ''
  })
  if (classDecls.size) {
    body = body.replace(/\sclass="([^"]*)"/g, (all, names: string) => {
      const unknown: string[] = []
      const attrsOut: string[] = []
      for (const name of names.split(/\s+/).filter(Boolean)) {
        const decls = classDecls.get(name)
        if (!decls) {
          unknown.push(name)
          continue
        }
        for (const decl of decls.split(';')) {
          const i = decl.indexOf(':')
          if (i < 0)
            continue
          attrsOut.push(`${decl.slice(0, i).trim()}="${decl.slice(i + 1).trim()}"`)
        }
      }
      if (!unknown.length && !attrsOut.length)
        return ''
      const parts = [...(unknown.length ? [`class="${unknown.join(' ')}"`] : []), ...attrsOut]
      return ` ${parts.join(' ')}`
    })
  }

  // 安全清洗
  body = body
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+="[^"]*"/gi, '')
    .replace(/\s(?:xlink:)?href="(?!#)[^"]*"/gi, '')
    .replace(/<defs>\s*<\/defs>/gi, '')
    .trim()

  // 只保留被引用的 id，避免多枚图标内联后 id 冲突
  const refs = new Set<string>()
  for (const r of body.matchAll(/url\(#([^)"']+)\)/g)) refs.add(r[1])
  for (const r of body.matchAll(/(?:xlink:)?href="#([^"]+)"/g)) refs.add(r[1])
  body = body.replace(/\sid="([^"]+)"/g, (all, id: string) => refs.has(id) ? all : '')

  // 根节点表现属性（fill/stroke/stroke-width…）下沉到 <g>，保证渲染不变
  const rootAttrs = Object.entries(attrs)
    .filter(([k]) => PRESENTATION_ATTRS.has(k))
    .map(([k, v]) => `${k}="${v}"`)
  if (rootAttrs.length)
    body = `<g ${rootAttrs.join(' ')}>${body}</g>`

  if (!body)
    throw new Error(`图标内容为空：${file}`)

  return { left, top, width, height, body, sw: collectStrokeWidths(body) }
}

function readJson(file?: string): any | undefined {
  if (!file || !fs.existsSync(file))
    return undefined
  try {
    return JSON.parse(fs.readFileSync(file, 'utf-8'))
  }
  catch {
    return undefined
  }
}

/** 读取 _set.json：本套优先，缺失时回落到家族根目录的 _set.json */
function readSetInfo(d: SetDescriptor, warn: (msg: string) => void): SetInfo {
  if (!d.prefix)
    throw new Error(`目录名无法转成合法 prefix：${d.dirName}`)

  const own = readJson(d.setFile)
  const family = readJson(d.familyFile)
  const raw = own ?? family

  if (!raw)
    warn(`套 "${d.dirName}" 缺少 _set.json，已用目录名兜底、license 记为 unknown`)

  const name = d.styleName
    || (family?.name && d.styleLabel ? `${family.name} ${d.styleLabel}` : undefined)
    || raw?.name
    || d.dirName

  return {
    prefix: d.prefix,
    name,
    category: raw?.category,
    license: raw?.license ?? family?.license ?? { title: 'unknown' },
    author: raw?.author ?? family?.author,
    samples: Array.isArray(raw?.samples) ? raw.samples : undefined,
    family: d.familyId,
    familyName: d.familyName,
    style: d.styleSlug
      ? {
          slug: d.styleSlug,
          label: d.styleLabel ?? d.styleSlug,
          labelEn: d.styleLabelEn ?? d.styleLabel ?? d.styleSlug,
          order: d.styleOrder ?? 0,
        }
      : undefined,
  }
}

/**
 * 读取 _labels.json（键为新语义名，entry.original 记录改名前文件名）。
 * 返回两套索引：按语义名、按原始文件名——文件回滚成旧名后仍能命中同一份标签。
 */
function readLabels(d: SetDescriptor, warn: (msg: string) => void) {
  const raw = readJson(d.labelsFile)
  if (!raw)
    return undefined
  if (!raw.icons || typeof raw.icons !== 'object' || Array.isArray(raw.icons)) {
    warn(`_labels.json 缺少 icons 对象：${d.dirName}`)
    return undefined
  }

  const byName = new Map<string, IconLabel>()
  const byOriginal = new Map<string, IconLabel>()
  for (const [name, value] of Object.entries(raw.icons as Record<string, any>)) {
    if (!value || typeof value !== 'object') {
      warn(`标签条目格式错误：${d.dirName}/${name}`)
      continue
    }
    const label: IconLabel = {}
    if (typeof value.zh === 'string' && value.zh.trim())
      label.zh = value.zh.trim()
    if (typeof value.en === 'string' && value.en.trim())
      label.en = value.en.trim()
    if (Array.isArray(value.aliases)) {
      label.aliases = [...new Set(
        value.aliases
          .filter((a: unknown) => typeof a === 'string' && a.trim())
          .map((a: string) => a.trim()),
      )]
    }
    if (typeof value.original === 'string' && value.original.trim())
      label.original = value.original.trim()
    if (!label.zh && !label.en && !label.aliases?.length) {
      warn(`标签条目为空：${d.dirName}/${name}`)
      continue
    }
    byName.set(name, label)
    if (label.original) {
      if (byOriginal.has(label.original))
        warn(`不同标签指向同一原始文件名：${d.dirName}/${label.original}`)
      byOriginal.set(label.original, label)
    }
  }
  return { byName, byOriginal }
}

async function listDir(dir: string) {
  const entries = await fsp.readdir(dir, { withFileTypes: true })
  return {
    files: entries.filter(e => e.isFile() && e.name.toLowerCase().endsWith('.svg')).map(e => e.name).sort(),
    dirs: entries.filter(e => e.isDirectory()).map(e => e.name).sort(),
  }
}

/**
 * 扫描 icons/ 生成待构建套清单。
 * - 顶层目录直接有 SVG → 一个扁平套；
 * - 顶层目录只有子目录 → 每个子目录一套（prefix 形如 家族-样式）：
 *   · 子目录里直接是 SVG   → 无分类；
 *   · 子目录里是分类目录   → 分类取自目录名（两级）。
 */
async function collectDescriptors(warn: (msg: string) => void): Promise<SetDescriptor[]> {
  const out: SetDescriptor[] = []
  const top = (await fsp.readdir(ICONS_DIR, { withFileTypes: true }))
    .filter(d => d.isDirectory())
    .map(d => d.name)
    .sort()

  for (const name of top) {
    const dir = path.join(ICONS_DIR, name)
    const { files, dirs } = await listDir(dir)

    if (files.length) {
      if (dirs.length)
        warn(`套 "${name}" 同时存在 SVG 与子目录，子目录已忽略（子目录里的图标不会进入构建）`)
      out.push({
        dirName: name,
        prefix: toPrefix(name),
        sources: files.map(f => ({ file: path.join(dir, f) })),
        categoryOrder: [],
        setFile: path.join(dir, '_set.json'),
        labelsFile: path.join(dir, '_labels.json'),
      })
      continue
    }

    if (!dirs.length) {
      warn(`目录 "${name}" 下没有 SVG，也没有子目录，已跳过`)
      continue
    }

    const familyFile = path.join(dir, '_set.json')
    const familyRaw = readJson(familyFile)

    // 分类模式：_set.json 声明 layout: "categories"，子目录是分类而不是样式，整个家族只有一个套
    if (familyRaw?.layout === 'categories') {
      const sources: Array<{ file: string, category?: string }> = []
      const categoryOrder: string[] = []
      for (const cat of dirs) {
        const catDir = path.join(dir, cat)
        const catScan = await listDir(catDir)
        if (!catScan.files.length) {
          warn(`分类目录 "${name}/${cat}" 下没有 SVG，已跳过`)
          continue
        }
        if (catScan.dirs.length)
          warn(`分类目录 "${name}/${cat}" 下还有子目录，已忽略`)
        categoryOrder.push(cat)
        for (const f of catScan.files)
          sources.push({ file: path.join(catDir, f), category: cat })
      }
      if (!sources.length) {
        warn(`分类模式目录 "${name}" 下没有可用的 SVG，已跳过`)
        continue
      }
      out.push({
        dirName: name,
        prefix: toPrefix(name),
        sources,
        categoryOrder,
        categoryLabels: familyRaw?.categoryLabels,
        setFile: familyFile,
        labelsFile: path.join(dir, '_labels.json'),
      })
      continue
    }

    if (!familyRaw)
      warn(`家族目录 "${name}" 缺少 _set.json，样式文案与许可证将回落到目录名 / unknown`)

    for (const [index, sub] of dirs.entries()) {
      const subDir = path.join(dir, sub)
      const subScan = await listDir(subDir)
      const styleRaw = familyRaw?.styles?.[sub]
      const base = {
        familyFile,
        familyId: toPrefix(name),
        familyName: familyRaw?.name ?? name,
        styleSlug: toPrefix(sub),
        styleLabel: styleRaw?.label ?? sub,
        styleLabelEn: styleRaw?.labelEn ?? styleRaw?.label ?? humanizeCategory(sub),
        styleName: styleRaw?.name,
        styleOrder: index,
        setFile: path.join(subDir, '_set.json'),
        labelsFile: path.join(subDir, '_labels.json'),
      }

      if (subScan.files.length) {
        if (subScan.dirs.length)
          warn(`样式目录 "${name}/${sub}" 下混有子目录，已忽略`)
        out.push({
          ...base,
          dirName: `${name}/${sub}`,
          prefix: toPrefix(`${name}-${sub}`),
          sources: subScan.files.map(f => ({ file: path.join(subDir, f) })),
          categoryOrder: [],
        })
        continue
      }

      if (!subScan.dirs.length) {
        warn(`样式目录 "${name}/${sub}" 下没有 SVG，已跳过`)
        continue
      }

      const sources: Array<{ file: string, category?: string }> = []
      const categoryOrder: string[] = []
      for (const cat of subScan.dirs) {
        const catDir = path.join(subDir, cat)
        const catScan = await listDir(catDir)
        if (!catScan.files.length) {
          warn(`分类目录 "${name}/${sub}/${cat}" 下没有 SVG，已跳过`)
          continue
        }
        if (catScan.dirs.length)
          warn(`分类目录 "${name}/${sub}/${cat}" 下还有子目录，已忽略`)
        categoryOrder.push(cat)
        for (const f of catScan.files)
          sources.push({ file: path.join(catDir, f), category: cat })
      }
      if (!sources.length) {
        warn(`样式目录 "${name}/${sub}" 下没有可用的 SVG，已跳过`)
        continue
      }

      out.push({
        ...base,
        dirName: `${name}/${sub}`,
        prefix: toPrefix(`${name}-${sub}`),
        sources,
        categoryOrder,
        categoryLabels: familyRaw?.categoryLabels,
      })
    }
  }

  return out
}

function chunkIcons(icons: Array<{ name: string, json: string }>) {
  const chunks: Array<{ from: number, to: number, items: typeof icons }> = []
  let current: typeof icons = []
  let bytes = 0
  for (const [index, icon] of icons.entries()) {
    const size = icon.json.length
    if (current.length && (current.length >= CHUNK_MAX_ICONS || bytes + size > CHUNK_MAX_BYTES)) {
      chunks.push({ from: index - current.length, to: index - 1, items: current })
      current = []
      bytes = 0
    }
    current.push(icon)
    bytes += size
  }
  if (current.length)
    chunks.push({ from: icons.length - current.length, to: icons.length - 1, items: current })
  return chunks
}

async function main() {
  const warnings: string[] = []
  const warn = (msg: string) => warnings.push(msg)

  if (!fs.existsSync(ICONS_DIR))
    throw new Error(`找不到图标目录：${ICONS_DIR}`)

  await fsp.rm(OUT_DIR, { recursive: true, force: true })
  await fsp.mkdir(OUT_DIR, { recursive: true })

  const descriptors = await collectDescriptors(warn)
  if (!descriptors.length)
    throw new Error('icons/ 下没有任何可用的图标集')

  const prefixSeen = new Map<string, string>()
  const sets: any[] = []
  let totalIcons = 0
  let totalBytes = 0
  let maxChunkBytes = 0
  let fileCount = 0

  for (const d of descriptors) {
    const info = readSetInfo(d, warn)
    if (prefixSeen.has(info.prefix))
      throw new Error(`prefix 冲突："${d.dirName}" 与 "${prefixSeen.get(info.prefix)}" 都映射为 "${info.prefix}"`)
    prefixSeen.set(info.prefix, d.dirName)

    const labelSet = readLabels(d, warn)
    const labels: Record<string, IconLabel> = {}
    const usedLabels = new Set<IconLabel>()

    const parsed = new Map<string, ParsedIcon & { category?: string }>()
    for (const src of d.sources) {
      const fileName = path.basename(src.file)
      const base = path.basename(fileName, path.extname(fileName))
      if (!/^[a-z0-9][a-z0-9._-]*$/i.test(base))
        warn(`文件名含可能影响 URL 的字符：${d.dirName}/${fileName}`)
      // 跨分类重名：保留首次出现的原名，后续按分类顺序追加 -2、-3（可逆的临时规则）
      let name = base
      if (parsed.has(name)) {
        let i = 2
        while (parsed.has(`${base}-${i}`)) i++
        name = `${base}-${i}`
        warn(`图标重名：${base}（分类 ${src.category ?? '-'}）已重命名为 ${name}`)
      }
      const raw = await fsp.readFile(src.file, 'utf-8')
      parsed.set(name, { ...parseSvg(raw, `${d.dirName}/${path.relative(path.dirname(src.file), src.file)}`), category: src.category })

      const label = labelSet?.byName.get(base) ?? labelSet?.byOriginal.get(base)
      if (labelSet && !label)
        warn(`图标缺少语义标签：${d.dirName}/${fileName}`)
      if (label) {
        usedLabels.add(label)
        const entry: IconLabel = { ...label }
        if (entry.original === name)
          delete entry.original
        labels[name] = entry
      }
    }

    if (labelSet) {
      for (const [key, label] of labelSet.byName) {
        if (!usedLabels.has(label))
          warn(`标签未匹配到任何图标：${d.dirName}/${key}`)
      }
    }

    // 排序：有分类时按分类顺序分组（组内按名字），否则纯名字序
    let names: string[]
    if (d.categoryOrder.length) {
      names = d.categoryOrder.flatMap(cat =>
        [...parsed.entries()].filter(([, v]) => v.category === cat).map(([n]) => n).sort(),
      )
      const missing = [...parsed.entries()].filter(([, v]) => !v.category).map(([n]) => n)
      if (missing.length)
        throw new Error(`套 "${d.dirName}" 有 ${missing.length} 枚图标未归入分类：${missing.slice(0, 5).join(', ')}`)
    }
    else {
      names = [...parsed.keys()].sort()
    }

    // 分类表（分类名 + slug + 该分类下的图标名，顺序与 names 一致）；展示名可被 _set.json 的 categoryLabels 覆盖
    const categories = d.categoryOrder.length
      ? d.categoryOrder
          .map(cat => ({
            name: categoryLabel(d, cat, 'zh'),
            nameEn: categoryLabel(d, cat, 'en'),
            slug: toPrefix(cat),
            icons: names.filter(n => parsed.get(n)!.category === cat),
          }))
          .filter(c => c.icons.length)
      : undefined
    if (categories) {
      const slugSeen = new Set<string>()
      for (const c of categories) {
        if (!c.slug)
          throw new Error(`分类名无法转成合法 slug：${d.dirName}/${c.name}`)
        if (slugSeen.has(c.slug))
          throw new Error(`套 "${d.dirName}" 内分类 slug 冲突：${c.slug}`)
        slugSeen.add(c.slug)
      }
    }

    // 根级默认宽高 = 出现次数最多的尺寸
    const sizeCount = new Map<string, number>()
    for (const icon of parsed.values()) {
      const key = `${icon.width}x${icon.height}`
      sizeCount.set(key, (sizeCount.get(key) ?? 0) + 1)
    }
    const [modeSize] = [...sizeCount.entries()].sort((a, b) => b[1] - a[1])[0]
    const [defaultWidth, defaultHeight] = modeSize.split('x').map(Number)

    const items = names.map((name) => {
      const icon = parsed.get(name)!
      const entry: Record<string, any> = { body: icon.body }
      if (icon.width !== defaultWidth) entry.width = icon.width
      if (icon.height !== defaultHeight) entry.height = icon.height
      if (icon.left) entry.left = icon.left
      if (icon.top) entry.top = icon.top
      if (icon.sw.length) entry.sw = icon.sw
      return { name, json: JSON.stringify(entry) }
    })

    // 套级描边标记：取全套并集；只有一种宽度时前端可用一个 CSS 变量覆盖，多种宽度则需逐元素缩放
    const strokeWidths = [...new Set([...parsed.values()].flatMap(icon => icon.sw))].sort((a, b) => a - b)
    const stroke = strokeWidths.length
      ? { widths: strokeWidths, mode: strokeWidths.length === 1 ? 'single' as const : 'multi' as const }
      : undefined

    const chunks = chunkIcons(items)
    const setDir = path.join(OUT_DIR, info.prefix)
    await fsp.mkdir(setDir, { recursive: true })

    const chunkMeta: any[] = []
    for (const chunk of chunks) {
      const icons: Record<string, any> = {}
      for (const item of chunk.items)
        icons[item.name] = JSON.parse(item.json)

      const payload = JSON.stringify({
        prefix: info.prefix,
        width: defaultWidth,
        height: defaultHeight,
        icons,
      })
      const fileName = `${info.prefix}/${chunk.from}-${chunk.to}.${sha1(payload)}.json`
      await fsp.writeFile(path.join(OUT_DIR, fileName), payload)
      fileCount++
      totalBytes += payload.length
      maxChunkBytes = Math.max(maxChunkBytes, payload.length)

      chunkMeta.push({
        file: fileName,
        from: chunk.from,
        to: chunk.to,
        count: chunk.items.length,
      })
    }

    const meta = {
      prefix: info.prefix,
      name: info.name,
      total: names.length,
      category: info.category,
      license: info.license,
      author: info.author,
      width: defaultWidth,
      height: defaultHeight,
      family: info.family,
      familyName: info.familyName,
      style: info.style,
      categories,
      names,
      ...(stroke ? { stroke } : {}),
      ...(Object.keys(labels).length ? { labels } : {}),
      chunks: chunkMeta,
    }
    const metaPayload = JSON.stringify(meta)
    const metaFile = `${info.prefix}/meta.${sha1(metaPayload)}.json`
    await fsp.writeFile(path.join(OUT_DIR, metaFile), metaPayload)
    fileCount++

    // 样例：优先 _set.json 的 samples，其次前几个
    const sampleNames = (info.samples?.filter(n => parsed.has(n)) ?? []).concat(names)
      .filter((n, i, arr) => arr.indexOf(n) === i)
      .slice(0, SAMPLE_COUNT)
    const samples = sampleNames.map((name) => {
      const icon = parsed.get(name)!
      const entry: Record<string, any> = { name, body: icon.body }
      if (icon.width !== defaultWidth) entry.width = icon.width
      if (icon.height !== defaultHeight) entry.height = icon.height
      if (icon.left) entry.left = icon.left
      if (icon.top) entry.top = icon.top
      return entry
    })

    sets.push({
      prefix: info.prefix,
      name: info.name,
      total: names.length,
      category: info.category,
      license: info.license,
      author: info.author,
      width: defaultWidth,
      height: defaultHeight,
      family: info.family,
      familyName: info.familyName,
      style: info.style,
      ...(categories ? { categoryCount: categories.length } : {}),
      ...(stroke ? { stroke } : {}),
      samples,
      meta: metaFile,
    })
    totalIcons += names.length
    const catNote = categories ? `  ${categories.length} 分类` : ''
    console.log(`  · ${info.prefix.padEnd(20)} ${String(names.length).padStart(5)} 枚  ${chunkMeta.length} 片  默认尺寸 ${defaultWidth}×${defaultHeight}${catNote}`)
  }

  const buildId = new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '').replace(/(\d{8})(\d{6})/, '$1-$2')
  const indexPayload = JSON.stringify({ schemaVersion: 1, buildId, sets })
  const indexFile = `index.${sha1(indexPayload)}.json`
  await fsp.writeFile(path.join(OUT_DIR, indexFile), indexPayload)
  fileCount++

  await fsp.writeFile(
    path.join(OUT_DIR, 'version.json'),
    JSON.stringify({ buildId, index: indexFile }),
  )
  fileCount++

  console.log('')
  console.log(`构建完成：${sets.length} 套 / ${totalIcons} 枚图标 / L3 ${(totalBytes / 1024 / 1024).toFixed(2)} MB`)
  console.log(`最大分片：${(maxChunkBytes / 1024).toFixed(1)} KB；产物文件数：${fileCount}；buildId：${buildId}`)
  if (warnings.length) {
    console.log('')
    console.log('警告：')
    for (const w of warnings) console.log(`  ! ${w}`)
  }
}

main().catch((err) => {
  console.error('构建失败：', err instanceof Error ? err.message : err)
  process.exit(1)
})
