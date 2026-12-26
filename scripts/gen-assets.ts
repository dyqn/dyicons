/**
 * 生成站点图标与社交分享卡，产物直接写进 public/（提交进仓库，不参与每次构建）。
 *
 * 光栅化用本机 Chrome / Edge 的无头截图：不引入额外的图像依赖，尺寸完全由窗口大小决定。
 * 图形只有一个来源——src/assets/logo.svg；配色沿用 src/style.css 的浅色主题变量；
 * 文案取自 src/i18n/messages.ts，避免这里的文字和站点实际文案漂移。
 *
 * 用法：npm run build:assets
 */
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import type { Locale } from '../src/i18n/messages'
import { translate } from '../src/i18n/messages'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = path.join(ROOT, 'public')

/** logo.svg 里从 <svg> 开始的部分（去掉 XML 声明与 DOCTYPE，方便直接内联到 HTML） */
const LOGO_SVG = fs.readFileSync(path.join(ROOT, 'src/assets/logo.svg'), 'utf-8')
const LOGO_INLINE = LOGO_SVG.slice(LOGO_SVG.indexOf('<svg'))

const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
]
const CHROME = CHROME_CANDIDATES.find(exe => fs.existsSync(exe))
if (!CHROME)
  throw new Error('未找到 Chrome / Edge，无法光栅化 logo')

const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'dyicons-assets-'))

function fileUrl(file: string) {
  return `file:///${file.replace(/\\/g, '/').split('/').map(seg => encodeURIComponent(seg)).join('/')}`
}

/** PNG 头 16-23 字节是大端宽高 */
function pngSize(file: string) {
  const bytes = fs.readFileSync(file)
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
  }
}

/**
 * 用无头浏览器把一段 HTML 截成指定像素尺寸的 PNG（窗口大小 = 视口大小 = 输出尺寸）。
 * transparent：截图默认底色是不透明的白，只有显式传 --default-background-color=00000000
 * 才会输出带 alpha 的 RGBA PNG；CSS 背景设成 transparent 单靠自己是没用的。
 */
function shoot(name: string, width: number, height: number, html: string, transparent = false) {
  const page = path.join(TMP, `${name}.html`)
  const out = path.join(TMP, `${name}.png`)
  fs.writeFileSync(page, html)

  // 每次都用独立的 profile：Chrome 遇到已在跑的实例会直接转发参数并退出，不再截图
  for (let attempt = 0; attempt < 2; attempt++) {
    fs.rmSync(out, { force: true })
    const args = [
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--force-device-scale-factor=1',
      `--window-size=${width},${height}`,
      `--user-data-dir=${path.join(TMP, `profile-${name}-${attempt}`)}`,
      `--screenshot=${out}`,
      fileUrl(page),
    ]
    if (transparent)
      args.unshift('--default-background-color=00000000')
    spawnSync(CHROME!, args, { stdio: 'ignore', timeout: 60_000 })

    // Chrome 退出后截图偶尔还会晚一拍落盘，最多等 3 秒
    for (let i = 0; i < 30; i++) {
      if (fs.existsSync(out)) {
        const size = pngSize(out)
        if (size.width === width && size.height === height)
          return fs.readFileSync(out)
        throw new Error(`${name}: 截图尺寸 ${size.width}x${size.height}，期望 ${width}x${height}`)
      }
      sleep(100)
    }
  }

  throw new Error(`${name}: 截图未生成`)
}

function sleep(ms: number) {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms)
}

/**
 * 站点图标：居中 logo。
 * 浏览器标签页用的 16/32/48 出透明底——白色方块在深色标签栏 / 深色主题下很扎眼；
 * 180 及以上的 iOS / Android 图标必须留白底，系统会把透明区域补成黑块。
 * 小尺寸几乎不留边，保证图形本身够大；180 及以上的图标留白多一点。
 */
function iconHtml(size: number, transparent: boolean) {
  const inset = size <= 48 ? 0.94 : 0.76
  const inner = Math.round(size * inset)
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;width:${size}px;height:${size}px;background:${transparent ? 'transparent' : '#ffffff'};overflow:hidden}
.wrap{width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center}
.wrap svg{width:${inner}px;height:${inner}px;display:block}
</style></head><body><div class="wrap">${LOGO_INLINE}</div></body></html>`
}

/**
 * 社交分享卡 1200×630：只做排版与配色层级，图形仍只有 logo，
 * 文案沿用站点标题与站点描述（site.title / seo.home.desc）。
 */
function ogHtml(locale: Locale) {
  const title = translate(locale, 'site.title')
  const desc = translate(locale, 'seo.home.desc')
  const brand = translate(locale, 'brand.name')
  return `<!doctype html>
<html><head><meta charset="utf-8"><style>
html,body{margin:0;padding:0;width:1200px;height:630px;overflow:hidden}
body{background:#fafafa;color:#171717;font-family:Geist,Inter,Arial,"PingFang SC","Microsoft YaHei",sans-serif}
.accent{position:absolute;left:0;top:0;width:1200px;height:6px;background:#fe6c22}
.wrap{position:absolute;left:88px;right:88px;top:72px;bottom:64px;display:flex;flex-direction:column}
.brand{display:flex;align-items:center;gap:18px;font-size:30px;font-weight:600;letter-spacing:-0.4px;color:#171717}
.brand svg{width:76px;height:76px;display:block}
h1{margin:44px 0 0;font-size:62px;line-height:1.16;font-weight:700;letter-spacing:-1.6px;width:1024px;color:#171717}
p{margin:24px 0 0;font-size:26px;line-height:1.5;color:#4d4d4d;width:1000px}
.foot{margin-top:auto;padding-top:24px;display:flex;align-items:center;gap:14px;font-size:22px;color:#0070f3;border-top:1px solid #ebebeb}
.pin{width:8px;height:8px;border-radius:50%;background:#fe6c22}
</style></head><body>
<div class="accent"></div>
<div class="wrap">
  <div class="brand">${LOGO_INLINE}<span>${escapeHtml(brand)}</span></div>
  <h1>${escapeHtml(title)}</h1>
  <p>${escapeHtml(desc)}</p>
  <div class="foot"><span class="pin"></span><span>icons.dyqn.com</span></div>
</div>
</body></html>`
}

function escapeHtml(text: string) {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

/** ICO 容器：Vista 起支持内嵌 PNG，直接拼目录 + PNG 数据即可被浏览器和 Windows 识别 */
function ico(pngs: Array<{ size: number, data: Buffer }>) {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0)
  header.writeUInt16LE(1, 2)
  header.writeUInt16LE(pngs.length, 4)

  let offset = 6 + pngs.length * 16
  const entries = pngs.map((png) => {
    const entry = Buffer.alloc(16)
    entry.writeUInt8(png.size >= 256 ? 0 : png.size, 0)
    entry.writeUInt8(png.size >= 256 ? 0 : png.size, 1)
    entry.writeUInt8(0, 2)
    entry.writeUInt8(0, 3)
    entry.writeUInt16LE(1, 4)
    entry.writeUInt16LE(32, 6)
    entry.writeUInt32LE(png.data.length, 8)
    entry.writeUInt32LE(offset, 12)
    offset += png.data.length
    return entry
  })

  return Buffer.concat([header, ...entries, ...pngs.map(png => png.data)])
}

function main() {
  fs.mkdirSync(PUBLIC, { recursive: true })

  const written: Array<[string, number, number]> = []
  const write = (name: string, data: Buffer, width: number, height: number) => {
    fs.writeFileSync(path.join(PUBLIC, name), data)
    written.push([name, width, height])
  }

  // 站点图标：标签页用的透明底；iOS / Android 的桌面图标保持白底
  const png16 = shoot('favicon-16', 16, 16, iconHtml(16, true), true)
  const png32 = shoot('favicon-32', 32, 32, iconHtml(32, true), true)
  const png48 = shoot('favicon-48', 48, 48, iconHtml(48, true), true)
  write('favicon-16x16.png', png16, 16, 16)
  write('favicon-32x32.png', png32, 32, 32)
  write('apple-touch-icon.png', shoot('apple-touch', 180, 180, iconHtml(180, false)), 180, 180)
  write('android-chrome-192x192.png', shoot('android-192', 192, 192, iconHtml(192, false)), 192, 192)
  write('android-chrome-512x512.png', shoot('android-512', 512, 512, iconHtml(512, false)), 512, 512)
  write('favicon.ico', ico([
    { size: 16, data: png16 },
    { size: 32, data: png32 },
    { size: 48, data: png48 },
  ]), 48, 48)

  // 中英各一张分享卡：微信 / QQ / Twitter 都要求绝对地址，图片按 2:1 以外的主流 1200×630 出
  for (const locale of ['zh', 'en'] as Locale[]) {
    const data = shoot(`og-${locale}`, 1200, 630, ogHtml(locale))
    write(`og-${locale}.png`, data, 1200, 630)
  }

  fs.rmSync(TMP, { recursive: true, force: true })

  for (const [name, width, height] of written) {
    const bytes = fs.statSync(path.join(PUBLIC, name)).size
    console.log(`  ${name.padEnd(28)} ${width} × ${height}  ${(bytes / 1024).toFixed(1)} KB`)
  }
}

main()
