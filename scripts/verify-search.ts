/**
 * 搜索命中校验：直接读 public/data 的 L1+L2，用与浏览器端同一份 match.ts 跑真实查询。
 *
 * 用法：
 *   npx tsx scripts/verify-search.ts                       # 跑内置查询集
 *   npx tsx scripts/verify-search.ts 太极 "yin yang" santa  # 指定查询
 *   npx tsx scripts/verify-search.ts --locale en santa
 *
 * 只读构建产物，不修改任何文件。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Locale } from '../src/i18n/messages'
import type { IconLabel, SetMeta } from '../src/data/types'
import type { SearchHit } from '../src/data/match'
import { matchGroups } from '../src/data/match'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DATA = path.join(ROOT, 'public', 'data')

const DEFAULT_QUERIES = [
  '太极',
  'yin yang',
  'santa',
  '圣诞老人',
  '恐龙',
  '刷牙',
  '冰激凌',
  'konglong',
  'taijitu',
  '地球',
]

const args = process.argv.slice(2)
let locales: Locale[] = ['zh', 'en']
const queries: string[] = []
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--locale') {
    const value = args[++i]
    if (value !== 'zh' && value !== 'en')
      throw new Error(`--locale 只支持 zh / en：${value}`)
    locales = [value]
  }
  else {
    queries.push(args[i])
  }
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf-8')) as T
}

const version = readJson<{ index: string }>(path.join(DATA, 'version.json'))
const index = readJson<{ sets: Array<{ meta: string }> }>(path.join(DATA, version.index))
const metas = index.sets.map(set => readJson<SetMeta>(path.join(DATA, set.meta)))

const hits: SearchHit[] = []
for (const meta of metas) {
  for (const name of meta.names) {
    hits.push({
      name,
      prefix: meta.prefix,
      setName: meta.name,
      label: meta.labels?.[name] as IconLabel | undefined,
      family: meta.family,
      familyName: meta.familyName,
      styleSlug: meta.style?.slug,
      styleLabel: meta.style?.label,
    })
  }
}

console.log(`索引：${metas.length} 套 / ${hits.length} 枚；标签 ${metas.filter(m => m.labels).length} 套`)
for (const q of (queries.length ? queries : DEFAULT_QUERIES)) {
  for (const locale of locales) {
    const { groups, total } = matchGroups(hits, q, 5, locale)
    const top = groups.map(g => `${g.label} (${g.name} · ${g.variants[0].familyName ?? g.setName})`)
    console.log(`[${locale}] "${q}"  命中 ${total} 条${top.length ? ` → ${top.join(' | ')}` : ' → 无'}`)
  }
}
