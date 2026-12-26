/**
 * 构建期 SEO 预渲染：为两种语言下的首页、每个套 / 样式 / 分类生成独立静态 HTML。
 *
 * 做法：vite build 之后读 dist/data 的 L1+L2，生成带 title / description / canonical / hreflang /
 * OG + Twitter 分享标签 / JSON-LD 结构化数据，以及可见静态内容（标题、分类、图标名清单、站内链接）的 HTML 副本，
 * 写到 dist/<路径>/index.html。浏览器打开时 Vue 会接管 #app 并替换掉这份静态内容，爬虫则直接拿到完整内容。
 *
 * 语言：中文用原路径（无前缀），英文统一走 /en 前缀；每个页面都带 zh-CN / en / x-default 三组 hreflang，
 * x-default 指向中文版本。文案取自 src/i18n/messages.ts，与浏览器端共用同一份字典。
 *
 * 站点域名默认 https://icons.dyqn.com（写死在 DEFAULT_ORIGIN，构建开箱即用）；
 * 需要临时指向别处（本地 / 预览环境）时用环境变量 SITE_ORIGIN 覆盖。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Locale, MessageParams } from '../src/i18n/messages'
import { translate } from '../src/i18n/messages'
import { localizedPath, stripLocalePath } from '../src/i18n/paths'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIST = path.join(ROOT, 'dist')
const DATA = path.join(DIST, 'data')

/** 正式域名：canonical / sitemap / robots / og:url / JSON-LD 全部基于它 */
const DEFAULT_ORIGIN = 'https://icons.dyqn.com'
const rawOrigin = process.env.SITE_ORIGIN?.trim()
const ORIGIN = (rawOrigin || DEFAULT_ORIGIN).replace(/\/+$/, '')

const LOCALES: Locale[] = ['zh', 'en']

/** 结构化数据的固定标识与语言标记 */
const SITE_URL = `${ORIGIN}/`
const ORG_ID = `${SITE_URL}#organization`
const WEBSITE_ID = `${SITE_URL}#website`
const LANG_TAG: Record<Locale, string> = { zh: 'zh-CN', en: 'en' }
const OG_LOCALE: Record<Locale, string> = { zh: 'zh_CN', en: 'en_US' }
/** 分享卡：中英各一张，1200×630，绝对地址（微信 / QQ 抓取要求） */
const OG_IMAGE: Record<Locale, string> = {
  zh: `${ORIGIN}/og-zh.png`,
  en: `${ORIGIN}/og-en.png`,
}

interface StyleRef { slug: string, label: string, order: number }
interface CategoryGroup { name: string, nameEn?: string, slug: string, icons: string[] }
interface SetSummary {
  prefix: string
  name: string
  total: number
  license?: { title: string }
  author?: { name: string }
  family?: string
  familyName?: string
  style?: StyleRef
  meta: string
}
interface SetMeta extends SetSummary {
  categories?: CategoryGroup[]
  names: string[]
  labels?: Record<string, { zh?: string, en?: string, aliases?: string[], original?: string }>
}
interface Page {
  /** 该语言版本下的完整路径（中文无前缀，英文带 /en 前缀） */
  route: string
  locale: Locale
  title: string
  description: string
  body: string
  /** 页面级结构化数据节点；WebSite / Organization 由 renderPage 统一附加 */
  jsonLd?: Array<Record<string, unknown>>
}

interface ListItem {
  name: string
  url?: string
}

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf-8')) as T
}

function esc(text: string) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

const t = (locale: Locale, key: string, params?: MessageParams) => translate(locale, key, params)
const siteName = (locale: Locale) => t(locale, 'brand.name')
/** 站点标题：页面 title / og:title / JSON-LD 的站点名共用 */
const siteTitle = (locale: Locale) => t(locale, 'site.title')
/** 站点级描述：首页 description / og:description / JSON-LD 的 description 共用 */
const siteDesc = (locale: Locale) => t(locale, 'seo.home.desc')
const origin = (route: string) => `${ORIGIN}${route}`

/** 页面语言相关的三个 hreflang：zh-CN、en、x-default（指向中文） */
function alternates(route: string) {
  const zhPath = stripLocalePath(route)
  return [
    { hreflang: 'zh-CN', path: zhPath },
    { hreflang: 'en', path: localizedPath(zhPath, 'en') },
    { hreflang: 'x-default', path: zhPath },
  ]
}

function shell(inner: string) {
  return `<div class="seo-shell">${inner}</div>`
}

function iconList(names: string[], meta: SetMeta, locale: Locale) {
  return `<ul class="seo-icons">${names.map(n => `<li>${esc(labelOf(meta, n, locale))}</li>`).join('')}</ul>`
}

/** 图标展示名：中文取 zh、英文取 en，缺失时回退文件名 */
function labelOf(meta: SetMeta, name: string, locale: Locale) {
  const label = meta.labels?.[name]
  return (locale === 'en' ? label?.en : label?.zh)?.trim() || name
}

// ---------- 结构化数据 ----------

/** 站点所属组织：名称、地址、logo 都取站内真实资源 */
function organizationNode(locale: Locale) {
  return {
    '@type': 'Organization',
    '@id': ORG_ID,
    name: siteName(locale),
    url: SITE_URL,
    description: siteDesc(locale),
    logo: {
      '@type': 'ImageObject',
      url: `${ORIGIN}/android-chrome-512x512.png`,
      width: 512,
      height: 512,
    },
  }
}

/** 站点本身：名称用站点标题，语言随页面 */
function websiteNode(locale: Locale) {
  return {
    '@type': 'WebSite',
    '@id': WEBSITE_ID,
    name: siteTitle(locale),
    url: SITE_URL,
    description: siteDesc(locale),
    inLanguage: LANG_TAG[locale],
    publisher: { '@id': ORG_ID },
  }
}

/** 页面级节点：CollectionPage / WebPage 等，统一挂在 WebSite 之下 */
function pageNode(type: string, page: Page, extra: Record<string, unknown> = {}) {
  const url = origin(page.route)
  return {
    '@type': type,
    '@id': `${url}#webpage`,
    url,
    name: page.title,
    description: page.description,
    inLanguage: LANG_TAG[page.locale],
    isPartOf: { '@id': WEBSITE_ID },
    ...extra,
  }
}

/** 列表内容：图标库 / 分类带页面地址，图标只有名称（站内不提供单图标外链） */
function itemListNode(items: ListItem[]) {
  return {
    '@type': 'ItemList',
    numberOfItems: items.length,
    itemListOrder: 'https://schema.org/ItemListUnordered',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: item.name,
      ...(item.url ? { url: item.url } : {}),
    })),
  }
}

/** 给页面挂上一个页面级节点（节点的 name / url 直接取页面自身的 title 与地址） */
function withPageNode(type: string, page: Page, extra: Record<string, unknown> = {}) {
  page.jsonLd = [pageNode(type, page, extra)]
  return page
}

function jsonLdScript(page: Page) {
  const graph = [
    organizationNode(page.locale),
    websiteNode(page.locale),
    ...(page.jsonLd ?? []),
  ]
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph })
    .replace(/</g, '\\u003c')
  return `<script type="application/ld+json">${json}</script>`
}

/** 静态内容样式：只服务这份可见内容，Vue 接管后被替换 */
const SEO_STYLE = `<style>
.seo-shell{max-width:1440px;margin:0 auto;padding:48px 24px 64px;font-family:Geist,Inter,Arial,"PingFang SC","Microsoft YaHei",sans-serif;color:#4d4d4d}
.seo-shell h1{font-size:32px;line-height:40px;color:#171717;margin:0 0 8px;letter-spacing:-1.28px}
.seo-shell h2{font-size:14px;line-height:20px;color:#171717;margin:24px 0 8px}
.seo-shell p{margin:0 0 16px;font-size:14px;line-height:22px}
.seo-shell a{color:#0070f3;text-decoration:none}
.seo-shell a:hover{text-decoration:underline}
.seo-shell .seo-nav{display:flex;flex-wrap:wrap;gap:8px;margin:16px 0}
.seo-shell .seo-nav a{padding:6px 12px;border:1px solid #ebebeb;border-radius:9999px;color:#171717;background:#fff}
.seo-icons{display:flex;flex-wrap:wrap;gap:6px 12px;list-style:none;margin:0;padding:0;font-family:ui-monospace,Menlo,monospace;font-size:12px;line-height:18px;color:#8f8f8f}
</style>`

function renderPage(template: string, page: Page) {
  const canonical = origin(page.route)
  const image = OG_IMAGE[page.locale]
  const altLocale: Locale = page.locale === 'en' ? 'zh' : 'en'
  const head = [
    `<meta name="description" content="${esc(page.description)}">`,
    `<link rel="canonical" href="${canonical}">`,
    ...alternates(page.route).map(alt => `<link rel="alternate" hreflang="${alt.hreflang}" href="${origin(alt.path)}">`),
    `<meta property="og:type" content="website">`,
    `<meta property="og:site_name" content="${esc(siteTitle(page.locale))}">`,
    `<meta property="og:locale" content="${OG_LOCALE[page.locale]}">`,
    `<meta property="og:locale:alternate" content="${OG_LOCALE[altLocale]}">`,
    `<meta property="og:title" content="${esc(page.title)}">`,
    `<meta property="og:description" content="${esc(page.description)}">`,
    `<meta property="og:url" content="${canonical}">`,
    `<meta property="og:image" content="${image}">`,
    `<meta property="og:image:type" content="image/png">`,
    `<meta property="og:image:width" content="1200">`,
    `<meta property="og:image:height" content="630">`,
    `<meta property="og:image:alt" content="${esc(page.title)}">`,
    `<meta name="twitter:card" content="summary_large_image">`,
    `<meta name="twitter:title" content="${esc(page.title)}">`,
    `<meta name="twitter:description" content="${esc(page.description)}">`,
    `<meta name="twitter:image" content="${image}">`,
    `<meta name="twitter:image:alt" content="${esc(page.title)}">`,
    jsonLdScript(page),
    SEO_STYLE,
  ].join('\n    ')

  return template
    .replace(/<html lang="[^"]*"/, `<html lang="${LANG_TAG[page.locale]}"`)
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(page.title)}</title>`)
    .replace(/<meta name="description"[^>]*>\s*/g, '')
    .replace('</head>', `  ${head}\n  </head>`)
    .replace('<div id="app"></div>', `<div id="app">${page.body}</div>`)
}

function writePage(template: string, page: Page) {
  const html = renderPage(template, page)
  const target = page.route === '/'
    ? path.join(DIST, 'index.html')
    : path.join(DIST, page.route.replace(/^\//, ''), 'index.html')
  fs.mkdirSync(path.dirname(target), { recursive: true })
  fs.writeFileSync(target, html)
}

/** 分类展示名随语言走：中文取 categoryLabels，英文取英文映射 */
function categoryName(category: CategoryGroup, locale: Locale) {
  return locale === 'en' ? (category.nameEn ?? category.name) : category.name
}

function main() {
  if (!fs.existsSync(DATA))
    throw new Error('找不到 dist/data，请先执行 vite build')

  if (rawOrigin)
    console.log(`  · 已用环境变量覆盖站点域名：${ORIGIN}`)

  const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf-8')
  const version = readJson<{ index: string }>(path.join(DATA, 'version.json'))
  const index = readJson<{ sets: SetSummary[] }>(path.join(DATA, version.index))

  const sets = index.sets
  const metas = new Map<string, SetMeta>()
  for (const set of sets)
    metas.set(set.prefix, readJson<SetMeta>(path.join(DATA, set.meta)))

  const pages: Page[] = []
  const totalIcons = sets.reduce((n, s) => n + s.total, 0)
  const libraryKeys = [...new Set(sets.map(s => s.family ?? s.prefix))]

  /** 家族 / 普通套 -> 中文规范路径 */
  function setRoute(hero: SetSummary) {
    return hero.family && hero.style ? `/set/${hero.family}/${hero.style.slug}/` : `/set/${hero.prefix}/`
  }

  function libraryLinks(locale: Locale) {
    return libraryKeys.map((key) => {
      const hero = sets.find(s => (s.family ?? s.prefix) === key)!
      const count = sets.filter(s => (s.family ?? s.prefix) === key).reduce((n, s) => n + s.total, 0)
      const label = t(locale, 'seo.body.setLink', { name: hero.familyName ?? hero.name, n: count })
      return `<a href="${localizedPath(setRoute(hero), locale)}">${esc(label)}</a>`
    })
  }

  /** 图标库（家族优先）的名称与绝对地址：正文链接与结构化数据的 ItemList 共用同一份 */
  function libraryItems(locale: Locale): ListItem[] {
    return libraryKeys.map((key) => {
      const hero = sets.find(s => (s.family ?? s.prefix) === key)!
      return {
        name: hero.familyName ?? hero.name,
        url: origin(localizedPath(setRoute(hero), locale)),
      }
    })
  }

  // 首页
  for (const locale of LOCALES) {
    pages.push({
      route: localizedPath('/', locale),
      locale,
      title: t(locale, 'seo.home.title', { site: siteTitle(locale) }),
      description: siteDesc(locale),
      body: shell([
        `<h1>${esc(siteName(locale))}</h1>`,
        `<p>${esc(t(locale, 'seo.body.homeLead', { n: totalIcons }))}</p>`,
        `<nav class="seo-nav"><a href="${localizedPath('/collections/', locale)}">${esc(t(locale, 'seo.body.browseLibraries'))}</a></nav>`,
        '<nav class="seo-nav">',
        ...libraryLinks(locale),
        '</nav>',
      ].join('')),
    })
  }

  // 全部图标库列表页
  for (const locale of LOCALES) {
    pages.push(withPageNode('CollectionPage', {
      route: localizedPath('/collections/', locale),
      locale,
      title: t(locale, 'seo.collections.title', { site: siteTitle(locale) }),
      description: t(locale, 'seo.collections.desc', { sets: libraryKeys.length, icons: totalIcons }),
      body: shell([
        `<nav class="seo-nav"><a href="${localizedPath('/', locale)}">${esc(t(locale, 'nav.home'))}</a></nav>`,
        `<h1>${esc(t(locale, 'collections.heading'))}</h1>`,
        `<p>${esc(t(locale, 'seo.body.collectionsLead', { sets: libraryKeys.length, icons: totalIcons }))}</p>`,
        '<nav class="seo-nav">',
        ...libraryLinks(locale),
        '</nav>',
      ].join('')),
    }, { mainEntity: itemListNode(libraryItems(locale)) }))
  }

  // 用法页：标题与条目都取字典，保证与浏览器端一致
  const usageSections: Array<[string, string[]]> = [
    ['usage.s1', ['usage.s1a', 'usage.s1b', 'usage.s1c', 'usage.s1d']],
    ['usage.s2', ['usage.s2a', 'usage.s2b', 'usage.s2c']],
    ['usage.s3', ['usage.s3a', 'usage.s3b', 'usage.s3c', 'usage.s3d']],
    ['usage.s4', ['usage.s4a', 'usage.s4b', 'usage.s4c', 'usage.s4d']],
    ['usage.s5', ['usage.s5a', 'usage.s5b', 'usage.s5c']],
    ['usage.s6', ['usage.s6a', 'usage.s6b']],
  ]
  for (const locale of LOCALES) {
    pages.push(withPageNode('WebPage', {
      route: localizedPath('/usage/', locale),
      locale,
      title: t(locale, 'seo.usage.title', { site: siteTitle(locale) }),
      description: t(locale, 'seo.usage.desc'),
      body: shell([
        `<nav class="seo-nav"><a href="${localizedPath('/', locale)}">${esc(t(locale, 'nav.home'))}</a><a href="${localizedPath('/collections/', locale)}">${esc(t(locale, 'collections.heading'))}</a></nav>`,
        `<h1>${esc(t(locale, 'nav.usage'))}</h1>`,
        `<p>${esc(t(locale, 'usage.lead'))}</p>`,
        ...usageSections.flatMap(([titleKey, itemKeys]) => [
          `<h2>${esc(t(locale, titleKey))}</h2>`,
          `<ul class="seo-icons">${itemKeys.map(key => `<li>${t(locale, key)}</li>`).join('')}</ul>`,
        ]),
        `<nav class="seo-nav"><a href="${localizedPath('/collections/', locale)}">${esc(t(locale, 'collections.heading'))}</a><a href="${localizedPath('/', locale)}">${esc(t(locale, 'nav.home'))}</a></nav>`,
      ].join('')),
    }))
  }

  for (const set of sets) {
    const meta = metas.get(set.prefix)!
    const siblings = set.family ? sets.filter(s => s.family === set.family) : []
    const stylePath = setRoute(set)
    const categories = meta.categories ?? []

    for (const locale of LOCALES) {
      // 样式页 / 普通套页：CollectionPage，内容列表是分类（无分类时直接是图标名）
      pages.push(withPageNode('CollectionPage', {
        route: localizedPath(stylePath, locale),
        locale,
        title: t(locale, 'seo.set.title', { name: set.name, site: siteTitle(locale) }),
        description: t(locale, 'seo.set.desc', {
          name: set.name,
          total: meta.total,
          cats: categories.length
            ? t(locale, 'seo.set.cats', {
                n: categories.length,
                list: categories.map(c => categoryName(c, locale)).join(locale === 'en' ? ', ' : '、'),
              })
            : '',
        }),
        body: shell([
          `<nav class="seo-nav"><a href="${localizedPath('/collections/', locale)}">${esc(t(locale, 'set.crumbLibraries'))}</a></nav>`,
          `<h1>${esc(set.name)}</h1>`,
          `<p>${esc(t(locale, 'seo.body.setLead', { name: set.name, n: meta.total }))}${set.license?.title ? ` ${esc(t(locale, 'seo.body.license', { name: set.license.title }))}` : ''}</p>`,
          ...(siblings.length > 1
            ? [
                `<h2>${esc(t(locale, 'seo.body.styles'))}</h2>`,
                '<nav class="seo-nav">',
                ...siblings.map(s => `<a href="${localizedPath(`/set/${s.family}/${s.style!.slug}/`, locale)}">${esc(locale === 'en' ? (s.style!.labelEn ?? s.style!.label) : s.style!.label)}</a>`),
                '</nav>',
              ]
            : []),
          ...categories.flatMap(c => [
            `<h2><a href="${localizedPath(`${stylePath}${c.slug}/`, locale)}">${esc(categoryName(c, locale))}</a>${locale === 'en' ? ` (${c.icons.length})` : `（${c.icons.length}）`}</h2>`,
            iconList(c.icons, meta, locale),
          ]),
          ...(categories.length ? [] : [iconList(meta.names, meta, locale)]),
        ].join('')),
      }, {
        mainEntity: itemListNode(categories.length
          ? categories.map(c => ({
              name: categoryName(c, locale),
              url: origin(localizedPath(`${stylePath}${c.slug}/`, locale)),
            }))
          : meta.names.map(name => ({ name: labelOf(meta, name, locale) }))),
      }))

      // 分类页：CollectionPage，内容列表是该分类下的图标名
      for (const cat of categories) {
        pages.push(withPageNode('CollectionPage', {
          route: localizedPath(`${stylePath}${cat.slug}/`, locale),
          locale,
          title: t(locale, 'seo.cat.title', { cat: categoryName(cat, locale), name: set.name, site: siteTitle(locale) }),
          description: t(locale, 'seo.cat.desc', {
            name: set.name,
            cat: categoryName(cat, locale),
            n: cat.icons.length,
            list: cat.icons.slice(0, 8).map(n => labelOf(meta, n, locale)).join(locale === 'en' ? ', ' : '、'),
          }),
          body: shell([
            `<nav class="seo-nav"><a href="${localizedPath('/collections/', locale)}">${esc(t(locale, 'set.crumbLibraries'))}</a><a href="${localizedPath(stylePath, locale)}">${esc(set.name)}</a></nav>`,
            `<h1>${esc(set.name)} · ${esc(categoryName(cat, locale))}</h1>`,
            `<p>${esc(t(locale, 'seo.body.categoryLead', { name: set.name, cat: categoryName(cat, locale), n: cat.icons.length }))}</p>`,
            `<h2>${esc(t(locale, 'seo.body.otherCategories'))}</h2>`,
            '<nav class="seo-nav">',
            ...categories.filter(c => c.slug !== cat.slug).map(c => `<a href="${localizedPath(`${stylePath}${c.slug}/`, locale)}">${esc(categoryName(c, locale))}</a>`),
            '</nav>',
            iconList(cat.icons, meta, locale),
          ].join('')),
        }, { mainEntity: itemListNode(cat.icons.map(name => ({ name: labelOf(meta, name, locale) }))) }))
      }
    }
  }

  for (const page of pages)
    writePage(template, page)

  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...pages.map((page) => {
      const lines = [
        '  <url>',
        `    <loc>${origin(page.route)}</loc>`,
        ...alternates(page.route).map(alt => `    <xhtml:link rel="alternate" hreflang="${alt.hreflang}" href="${origin(alt.path)}"/>`),
        '    <changefreq>weekly</changefreq>',
        '  </url>',
      ]
      return lines.join('\n')
    }),
    '</urlset>',
    '',
  ].join('\n')
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap)

  fs.writeFileSync(
    path.join(DIST, 'robots.txt'),
    ['User-agent: *', 'Allow: /', '', `Sitemap: ${ORIGIN}/sitemap.xml`, ''].join('\n'),
  )

  const zhCount = pages.filter(p => p.locale === 'zh').length
  console.log(`预渲染完成：${pages.length} 个静态页面（中文 ${zhCount} / 英文 ${pages.length - zhCount}）+ sitemap.xml + robots.txt（origin ${ORIGIN}）`)
}

main()
