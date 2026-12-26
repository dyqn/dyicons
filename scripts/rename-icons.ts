/**
 * 按 _labels.json 改图标文件名，并维护可脚本化回滚的 _rename.json。
 *
 * 约定：
 *   icons/<套>/_labels.json  以「新语义名」为键，entry.original 记录改名前文件名
 *   icons/<套>/_rename.json  { map: { 旧名: 新名 } }，apply 时生成，rollback 时反向使用
 *
 * 用法：
 *   npx tsx scripts/rename-icons.ts "Children icon"              # 预演，只打印不改
 *   npx tsx scripts/rename-icons.ts "Children icon" --apply      # 执行改名
 *   npx tsx scripts/rename-icons.ts "Children icon" --rollback   # 按映射表回滚
 *
 * 支持分类子目录：分类模式（Stockholm / BeBold）里 SVG 在子目录中，按目录就地改名；
 * 同一旧名在多个目录出现时各自改名（标签按名字共享）。
 * _set.json 的 samples 会同步更新。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ICONS_DIR = path.join(ROOT, 'icons')

const setName = process.argv[2]
if (!setName || setName.startsWith('--')) {
  console.error('用法：tsx scripts/rename-icons.ts <套目录名> [--apply|--rollback]')
  process.exit(1)
}

const apply = process.argv.includes('--apply')
const rollback = process.argv.includes('--rollback')
if (apply && rollback) {
  console.error('--apply 与 --rollback 不能同时使用')
  process.exit(1)
}

const setDir = path.join(ICONS_DIR, setName)
if (!fs.existsSync(setDir))
  throw new Error(`找不到套目录：${setDir}`)

const setFile = path.join(setDir, '_set.json')
const labelsFile = path.join(setDir, '_labels.json')
const renameFile = path.join(setDir, '_rename.json')

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
const ILLEGAL_RE = /[#&%\s/\\:?*"<>|]/

interface LabelEntry {
  zh?: string
  en?: string
  aliases?: string[]
  original?: string
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf-8')) as T
}

/** 目录（相对 setDir）→ 该目录下的图标名（不含扩展名） */
function svgFiles() {
  const out = new Map<string, Set<string>>()
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        walk(full)
        continue
      }
      if (!entry.name.toLowerCase().endsWith('.svg'))
        continue
      const rel = path.relative(setDir, dir)
      const list = out.get(rel) ?? new Set<string>()
      list.add(path.basename(entry.name, path.extname(entry.name)))
      out.set(rel, list)
    }
  }
  walk(setDir)
  return out
}

/** 校验新名字：kebab-case、小写、不含 URL 敏感字符 */
function assertSlug(name: string, source: string) {
  if (ILLEGAL_RE.test(name))
    throw new Error(`新文件名含空格或 URL 敏感字符：${source} → ${name}`)
  if (!SLUG_RE.test(name))
    throw new Error(`新文件名不是 kebab-case 小写 slug：${source} → ${name}`)
}

/** 把 _set.json 的 samples 按映射表替换（只替换精确命中项） */
function rewriteSamples(map: Record<string, string>) {
  if (!fs.existsSync(setFile))
    return 0
  const raw = readJson<Record<string, any>>(setFile)
  if (!Array.isArray(raw.samples))
    return 0
  let changed = 0
  raw.samples = raw.samples.map((name: string) => {
    if (map[name]) {
      changed++
      return map[name]
    }
    return name
  })
  if (changed)
    fs.writeFileSync(setFile, `${JSON.stringify(raw, null, 2)}\n`)
  return changed
}

function proposedMap() {
  if (!fs.existsSync(labelsFile))
    throw new Error(`缺少 ${path.relative(ROOT, labelsFile)}`)
  const labels = readJson<{ icons: Record<string, LabelEntry> }>(labelsFile)
  const entries = Object.entries(labels.icons ?? {})
  if (!entries.length)
    throw new Error('_labels.json 里没有任何图标条目')

  const map: Record<string, string> = {}
  const seen = new Map<string, string>()
  for (const [name, entry] of entries) {
    assertSlug(name, entry.original ?? name)
    if (seen.has(name))
      throw new Error(`语义名重复：${name}（${seen.get(name)} 与 ${entry.original ?? name}）`)
    seen.set(name, entry.original ?? name)

    const original = entry.original?.trim()
    if (!original || original === name)
      continue
    if (map[original])
      throw new Error(`同一旧文件名映射了多个新名：${original}`)
    map[original] = name
  }

  // 标签键与旧名短路检查：旧名不能同时被别的条目当作新名
  for (const [oldName, newName] of Object.entries(map)) {
    if (labels.icons[oldName])
      throw new Error(`旧文件名 "${oldName}" 同时是另一个条目的新名字，会造成回滚歧义`)
    if (!seen.has(newName))
      throw new Error(`映射目标 "${newName}" 不在 _labels.json 中`)
  }
  return map
}

function runApply(map: Record<string, string>, files: Map<string, Set<string>>) {
  const rows: string[] = []
  let count = 0
  for (const [rel, names] of files) {
    const dirAbs = rel ? path.join(setDir, rel) : setDir
    const prefix = rel ? `${rel.replace(/\\/g, '/')}/` : ''
    for (const oldName of [...names]) {
      const newName = map[oldName]
      if (!newName || newName === oldName)
        continue
      if (names.has(newName))
        throw new Error(`目标文件已存在，拒绝覆盖：${prefix}${oldName}.svg → ${newName}.svg`)
      if (apply) {
        fs.renameSync(path.join(dirAbs, `${oldName}.svg`), path.join(dirAbs, `${newName}.svg`))
        names.delete(oldName)
        names.add(newName)
      }
      count++
      rows.push(`  ${apply ? '✓' : '·'} ${prefix}${oldName} → ${newName}`)
    }
  }

  if (apply) {
    const sampleHits = rewriteSamples(map)
    const payload = {
      schemaVersion: 1,
      set: setName,
      appliedAt: new Date().toISOString(),
      count,
      map,
    }
    fs.writeFileSync(renameFile, `${JSON.stringify(payload, null, 2)}\n`)
    console.log(rows.slice(0, 20).join('\n'))
    if (rows.length > 20)
      console.log(`  … 其余 ${rows.length - 20} 条省略`)
    console.log(`\n改名完成：${count} 项；_set.json samples 更新 ${sampleHits} 项`)
    console.log(`映射表：${path.relative(ROOT, renameFile)}`)

    const labelled = new Set(Object.keys(readJson<{ icons: Record<string, LabelEntry> }>(labelsFile).icons))
    const missing: string[] = []
    for (const [rel, names] of files) {
      for (const name of names) {
        if (!labelled.has(name))
          missing.push(`${rel ? `${rel.replace(/\\/g, '/')}/` : ''}${name}`)
      }
    }
    if (missing.length)
      console.log(`提示：${missing.length} 个文件没有标签（构建会回退文件名）：${missing.slice(0, 8).join(', ')}`)
  }
  else {
    console.log(rows.slice(0, 20).join('\n'))
    if (rows.length > 20)
      console.log(`  … 其余 ${rows.length - 20} 条省略`)
    console.log(`\n预演：将改 ${count} 项（加 --apply 执行）`)
  }
}

function runRollback() {
  if (!fs.existsSync(renameFile))
    throw new Error(`缺少改名映射文件：${path.relative(ROOT, renameFile)}`)
  const payload = readJson<{ map: Record<string, string> }>(renameFile)
  const inverse: Record<string, string> = {}
  for (const [oldName, newName] of Object.entries(payload.map ?? {}))
    inverse[newName] = oldName

  const files = svgFiles()
  const rows: string[] = []
  let count = 0
  for (const [rel, names] of files) {
    const dirAbs = rel ? path.join(setDir, rel) : setDir
    const prefix = rel ? `${rel.replace(/\\/g, '/')}/` : ''
    for (const newName of [...names]) {
      const oldName = inverse[newName]
      if (!oldName)
        continue
      if (names.has(oldName))
        throw new Error(`回滚目标已存在，拒绝覆盖：${prefix}${newName}.svg → ${oldName}.svg`)
      fs.renameSync(path.join(dirAbs, `${newName}.svg`), path.join(dirAbs, `${oldName}.svg`))
      names.delete(newName)
      names.add(oldName)
      count++
      rows.push(`  ✓ ${prefix}${newName} → ${oldName}`)
    }
  }

  const sampleHits = rewriteSamples(inverse)
  fs.writeFileSync(renameFile, `${JSON.stringify({
    ...payload,
    rolledBackAt: new Date().toISOString(),
  }, null, 2)}\n`)

  console.log(rows.slice(0, 20).join('\n'))
  if (rows.length > 20)
    console.log(`  … 其余 ${rows.length - 20} 条省略`)
  console.log(`\n回滚完成：${count} 项；_set.json samples 更新 ${sampleHits} 项`)
  console.log('_labels.json 保留语义名键（构建会通过 original 字段继续匹配旧文件名）。')
}

if (rollback) {
  runRollback()
}
else {
  const map = proposedMap()
  runApply(map, svgFiles())
}
