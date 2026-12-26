/**
 * 按现有英文名生成语义标签 + 规范化 slug（用于命名已语义化的大套）。
 *
 * 用途：Stockholm / UX Flows / Omnis / BeBold 这类套的英文名本身已经说明图形含义，
 * 逐个视觉识别不现实，改为「名称词表分解 → 中文词条组合」生成初稿，并统一文件名规范。
 *
 * 用法：
 *   npx tsx scripts/gen-labels.ts "Omnis/line"                  # 生成该目录 _labels.json（预演只打印统计）
 *   npx tsx scripts/gen-labels.ts "Omnis/line" --write          # 落盘
 *   npx tsx scripts/gen-labels.ts "Stockholm" --write --out .tmp/labels.json
 *
 * 规则：
 *   · 文件名 → 小写 kebab-case；'#'→'-'、'%'→'-percent'、'_'→'-'、去掉尺寸后缀（-16px / -24pz）
 *   · 词表逐词最长匹配，词条来自 scripts/icon-terms.json（terms / redirects）
 *   · 中文标签 = 各词中文直接拼接；英文标签 = 原词以空格连接（专有名词按 en 覆盖）
 *   · 无法分解的残片会打印出来，需要补词表；不会静默生成错误标签
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ICONS_DIR = path.join(ROOT, 'icons')
const TERMS_FILE = path.join(ROOT, 'scripts', 'icon-terms.json')

interface Term {
  zh: string
  en?: string
  aliases?: string[]
}

const dict = JSON.parse(fs.readFileSync(TERMS_FILE, 'utf-8')) as {
  terms: Record<string, Term>
  redirects?: Record<string, string>
}

const terms = dict.terms
const redirects = dict.redirects ?? {}
for (const [typo, canonical] of Object.entries(redirects)) {
  if (!terms[canonical])
    throw new Error(`redirects 指向了不存在的词条：${typo} → ${canonical}`)
}

/** 参与最长匹配的单词，长词优先 */
const words = [...Object.keys(terms), ...Object.keys(redirects)].sort((a, b) => b.length - a.length)

const URL_SAFE_EXTRA = new Set(['%'])

function argValue(flag: string) {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1] : undefined
}

const target = process.argv[2]
if (!target || target.startsWith('--')) {
  console.error('用法：tsx scripts/gen-labels.ts <套或样式目录> [--write] [--out <文件>]')
  process.exit(1)
}

const dir = path.join(ICONS_DIR, target)
if (!fs.existsSync(dir))
  throw new Error(`找不到目录：${dir}`)

const write = process.argv.includes('--write')
/** 纯抽象图形套：文件名只有编号，按约定给粗标签并标 abstract: true */
const abstract = process.argv.includes('--abstract')
const outFile = argValue('--out')

/** 递归收集 SVG（保留相对路径信息仅用于统计） */
function walk(current: string, acc: string[] = []) {
  for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
    const full = path.join(current, entry.name)
    if (entry.isDirectory())
      walk(full, acc)
    else if (entry.name.toLowerCase().endsWith('.svg'))
      acc.push(full)
  }
  return acc
}

const files = walk(dir)
if (!files.length)
  throw new Error(`目录下没有 SVG：${dir}`)

/** 少数整体改名的名称（分隔符会把一个词切碎，词表无法还原） */
const NAME_OVERRIDES: Record<string, string> = {
  't-shirt': 'tshirt',
  'wi-fi': 'wifi',
  'ice-cream': 'icecream',
  'rolling-pin': 'rollingpin',
  'hard-drive': 'harddrive',
  'range-hood': 'rangehood',
  'sd-card': 'sd card',
  'sign-in': 'signin',
  'sign-out': 'signout',
  'iphone-x-back': 'iphonex-back',
}

/** 名称预处理：分号类的特殊符号换成单词，便于词表分解 */
function preprocess(name: string) {
  // 结尾的 #1 / #2 是同名变体编号，先摘下来，避免影响整体改名匹配
  const variant = name.match(/#(\d+)$/)?.[1]
  const base = variant ? name.replace(/#\d+$/, '') : name
  const overridden = NAME_OVERRIDES[base.toLowerCase().trim()]
  if (overridden)
    return variant ? `${overridden} ${variant}` : overridden
  const processed = base
    .replace(/С/g, 'C')                          // 西里尔字母混入，统一成拉丁字母
    .replace(/Н/g, 'H')
    .replace(/с/g, 'c')
    .replace(/н/g, 'h')
    .replace(/^UX(?=[A-Z])/, '')                 // UX 前缀只是套名，去掉便于共用词表
    .replace(/[-_ ]?\d{2}p[zx](?=[-_ .]|$)/gi, '') // 去掉尺寸后缀（-16px / -24pz / -24px-1）
    .replace(/%/g, ' percent ')
    .replace(/@/g, ' at ')
    .replace(/&/g, ' and ')
    .replace(/#/g, ' ')
    .replace(/[_+.]/g, ' ')
  return variant ? `${processed} ${variant}` : processed
}

/** 词表分解：在「残片最少 → 词数最少」的前提下回溯出最优切分 */
function tokenize(text: string) {
  const chars = text.toLowerCase()
  const n = chars.length
  const memo = new Map<number, { residue: number, tokens: string[], rest: string }>()

  function best(i: number): { residue: number, tokens: string[], rest: string } {
    if (i >= n)
      return { residue: 0, tokens: [], rest: '' }
    const cached = memo.get(i)
    if (cached)
      return cached

    let winner: { residue: number, tokens: string[], rest: string } | null = null
    const consider = (cand: { residue: number, tokens: string[], rest: string }) => {
      if (!winner || cand.residue < winner.residue
        || (cand.residue === winner.residue && cand.tokens.length < winner.tokens.length))
        winner = cand
    }

    if (/[\s-]/.test(chars[i])) {
      const r = best(i + 1)
      winner = r
    }
    else {
      const rest = chars.slice(i)
      const wordHits = words.filter(w => rest.startsWith(w)
        // 数字开头的词（3d）只在后面不是字母时才算命中，避免把 3down 拆成 3d + own
        && !(/^\d/.test(w) && /^[a-z]/.test(rest.slice(w.length, w.length + 1))))
      for (const w of wordHits) {
        const r = best(i + w.length)
        consider({ residue: r.residue, tokens: [redirects[w] ?? w, ...r.tokens], rest: r.rest })
      }
      if (!wordHits.length) {
        const digit = rest.match(/^\d+/)
        if (digit) {
          const r = best(i + digit[0].length)
          consider({ residue: r.residue, tokens: [digit[0], ...r.tokens], rest: r.rest })
        }
      }
      const r = best(i + 1)
      consider({ residue: r.residue + 1, tokens: r.tokens, rest: chars[i] + r.rest })
    }

    memo.set(i, winner!)
    return winner!
  }

  const out = best(0)
  return { tokens: out.tokens, residue: out.rest.split('') }
}

const used = new Map<string, string>()
const entries: Record<string, any> = {}
const unresolved: Array<{ file: string, residue: string }> = []

for (const file of files) {
  const base = path.basename(file, path.extname(file))

  if (abstract) {
    const plain = base.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'shape'
    if (used.has(plain) && used.get(plain) !== base)
      throw new Error(`slug 冲突：${used.get(plain)} 与 ${base} 都生成 ${plain}`)
    used.set(plain, base)
    entries[plain] = {
      zh: '抽象图形',
      en: 'abstract shape',
      aliases: [],
      original: base,
      abstract: true,
    }
    continue
  }

  const { tokens, residue } = tokenize(preprocess(base))
  if (residue.length)
    unresolved.push({ file: path.relative(dir, file).replace(/\\/g, '/'), residue: residue.join('') })

  // slug：词表词 + 数字 + 未能分解的残片（残片保留，保证唯一且可被原词命）
  const parts = [...tokens]
  if (residue.length)
    parts.push(residue.join(''))
  const slug = parts.join('-').replace(/-+/g, '-').replace(/^-|-$/g, '') || 'icon'

  if (used.has(slug) && used.get(slug) !== base)
    throw new Error(`slug 冲突：${used.get(slug)} 与 ${base} 都生成 ${slug}`)
  used.set(slug, base)

  const zh = tokens.map(t => /^\d+$/.test(t) ? t : (terms[t]?.zh ?? '')).join('')
  const en = tokens.map(t => terms[t]?.en ?? t).join(' ')
  const aliases = [...new Set(tokens.flatMap(t => terms[t]?.aliases ?? []))].filter(a => a !== zh)

  const entry: Record<string, any> = {
    zh: zh || base.replace(/[-_]+/g, ' '),
    en: en || base.replace(/[-_]+/g, ' '),
    aliases,
    original: base,
  }
  if (!zh)
    entry.needsReview = true
  entries[slug] = entry
}

const payload = {
  schemaVersion: 1,
  generated: {
    by: 'name-derived',
    model: 'scripts/icon-terms.json',
    at: new Date().toISOString().slice(0, 10),
    reviewed: false,
    note: '依据原英文名 + 词表生成的中英文标签，未逐图视觉复核',
  },
  icons: entries,
}

const labelCount = Object.keys(entries).length
const missingZh = Object.values(entries).filter(e => e.needsReview).length
console.log(`目录：${target}  图标 ${files.length}  标签 ${labelCount}  缺中文 ${missingZh}  残片 ${unresolved.length}`)

if (unresolved.length) {
  const byResidue = new Map<string, string[]>()
  for (const u of unresolved) {
    const list = byResidue.get(u.residue) ?? []
    list.push(u.file)
    byResidue.set(u.residue, list)
  }
  console.log('无法分解的名称：')
  for (const [residue, list] of [...byResidue.entries()].sort((a, b) => b[1].length - a[1].length))
    console.log(`  ${residue}  ×${list.length}  例：${list.slice(0, 3).join(', ')}`)
}

if (write) {
  const dest = outFile ? path.resolve(ROOT, outFile) : path.join(dir, '_labels.json')
  fs.mkdirSync(path.dirname(dest), { recursive: true })
  fs.writeFileSync(dest, `${JSON.stringify(payload, null, 2)}\n`)
  console.log(`已写入：${path.relative(ROOT, dest)}`)
}
else {
  console.log('（预演，未写文件；加 --write 落盘）')
}
