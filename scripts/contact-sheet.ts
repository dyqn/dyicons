/**
 * 语义识别辅助：把一套 SVG 拼成带序号的雪碧图（HTML + PNG）。
 *
 * 用法：
 *   npx tsx scripts/contact-sheet.ts "Children icon" [--per-sheet 20] [--cols 5] [--out .tmp/vision]
 *
 * 产物：out/<set-slug>/sheet-01.png ...，以及 sheets.json（每张图对应的图标序号与文件名）。
 * 图标用 <img src="data:image/svg+xml;base64,..."> 隔离渲染，避免不同 SVG 的 <style> 互相污染。
 * 只读取 icons/，不修改任何源文件。
 */
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ICONS_DIR = path.join(ROOT, 'icons')

function argValue(flag: string) {
  const i = process.argv.indexOf(flag)
  return i >= 0 ? process.argv[i + 1] : undefined
}

const setName = process.argv[2]
if (!setName || setName.startsWith('--')) {
  console.error('用法：tsx scripts/contact-sheet.ts <套目录名> [--per-sheet 20] [--cols 5] [--out .tmp/vision]')
  process.exit(1)
}

const setDir = path.join(ICONS_DIR, setName)
if (!fs.existsSync(setDir))
  throw new Error(`找不到套目录：${setDir}`)

const perSheet = Number(argValue('--per-sheet') ?? 20)
const cols = Number(argValue('--cols') ?? 5)
const outRoot = path.resolve(ROOT, argValue('--out') ?? '.tmp/vision')
/** 不放进雪碧图的图标（个别图形内容不适合整页截图），用文件名逗号分隔 */
const excluded = new Set((argValue('--exclude') ?? '').split(',').map(s => s.trim()).filter(Boolean))
/** 只放这些图标（抽查单个图形时用），用文件名逗号分隔 */
const only = new Set((argValue('--only') ?? '').split(',').map(s => s.trim()).filter(Boolean))
const slug = setName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
const outDir = path.join(outRoot, slug)
fs.mkdirSync(outDir, { recursive: true })

const files = fs.readdirSync(setDir)
  .filter(f => f.toLowerCase().endsWith('.svg'))
  .filter(f => !excluded.has(f.replace(/\.svg$/i, '')))
  .filter(f => !only.size || only.has(f.replace(/\.svg$/i, '')))
  .sort()

if (!files.length)
  throw new Error(`套目录下没有 SVG：${setDir}`)

function chromePath() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ]
  const found = candidates.find(p => fs.existsSync(p))
  if (!found)
    throw new Error('找不到 Chrome / Edge，无法截图')
  return found
}

const COL = Math.round(1120 / cols)
const ROW = 196
const PAD = 20

const sheets: Array<{ file: string, from: number, to: number, items: string[] }> = []
const chunks: string[][] = []
for (let i = 0; i < files.length; i += perSheet)
  chunks.push(files.slice(i, i + perSheet))

for (const [index, chunk] of chunks.entries()) {
  const rows = Math.ceil(chunk.length / cols)
  const cells = chunk.map((file, cellIndex) => {
    const abs = path.join(setDir, file)
    const base64 = fs.readFileSync(abs).toString('base64')
    const globalIndex = index * perSheet + cellIndex + 1
    return `<figure class="cell">
      <span class="idx">${globalIndex}</span>
      <div class="art"><img src="data:image/svg+xml;base64,${base64}" alt=""></div>
      <figcaption>${file.replace(/\.svg$/i, '')}</figcaption>
    </figure>`
  }).join('')

  const html = `<!doctype html>
<html lang="zh-CN"><head><meta charset="utf-8">
<style>
  *{box-sizing:border-box}
  html,body{margin:0;padding:0;background:#fff}
  body{width:${COL * cols + PAD * 2}px;font-family:"Segoe UI","Microsoft YaHei",sans-serif}
  h1{margin:${PAD}px ${PAD}px 0;font-size:18px;line-height:24px;color:#111}
  .meta{margin:2px ${PAD}px 8px;font-size:12px;color:#888}
  .grid{display:grid;grid-template-columns:repeat(${cols},${COL}px);padding:0 ${PAD}px ${PAD}px}
  .cell{position:relative;margin:0;width:${COL}px;height:${ROW}px;border:1px solid #eee;border-radius:10px;background:#fafafa;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px}
  .idx{position:absolute;top:4px;left:6px;font-size:12px;font-weight:700;color:#0a84ff}
  .art{width:${COL - 36}px;height:${ROW - 60}px;display:flex;align-items:center;justify-content:center}
  .art img{width:100%;height:100%;object-fit:contain}
  figcaption{max-width:100%;font-size:11px;line-height:14px;color:#555;text-align:center;word-break:break-all}
</style></head><body>
<h1>${setName}</h1>
<div class="meta">第 ${index + 1} / ${chunks.length} 张 · 序号 ${index * perSheet + 1}–${index * perSheet + chunk.length} · 共 ${files.length} 枚</div>
<div class="grid">${cells}</div>
</body></html>`

  const htmlFile = path.join(outDir, `sheet-${String(index + 1).padStart(2, '0')}.html`)
  const pngFile = path.join(outDir, `sheet-${String(index + 1).padStart(2, '0')}.png`)
  fs.writeFileSync(htmlFile, html)

  const height = PAD + 24 + 22 + rows * ROW + PAD + 8
  execFileSync(chromePath(), [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    `--window-size=${COL * cols + PAD * 2},${height}`,
    `--screenshot=${pngFile}`,
    '--virtual-time-budget=3000',
    pathToFileURL(htmlFile).href,
  ], { stdio: 'ignore' })

  sheets.push({
    file: path.relative(ROOT, pngFile).replace(/\\/g, '/'),
    from: index * perSheet + 1,
    to: index * perSheet + chunk.length,
    items: chunk.map(f => f.replace(/\.svg$/i, '')),
  })
  console.log(`  · ${path.basename(pngFile)}  序号 ${index * perSheet + 1}-${index * perSheet + chunk.length}`)
}

fs.writeFileSync(path.join(outDir, 'sheets.json'), JSON.stringify({ set: setName, total: files.length, sheets }, null, 2))
console.log(`雪碧图已生成：${path.relative(ROOT, outDir)}`)
