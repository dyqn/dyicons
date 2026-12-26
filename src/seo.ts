/**
 * 客户端 SEO：SPA 内跳转时同步 title、description、canonical、hreflang 与 og / twitter 分享标签。
 * 静态 HTML 的同一批标签由构建期预渲染（scripts/prerender.ts）写入，
 * 这里只在客户端路由变化后把同样的标签更新到当前页面（含语言版本），
 * 保证用户点站内链接后 head 与地址、语言仍然一致。
 */
import { translate } from './i18n/messages'
import type { Locale } from './i18n/messages'
import { localeFromPath, localizedPath, stripLocalePath } from './i18n/paths'

/** 与预渲染脚本保持同一套常量：中英各一张 1200×630 分享卡 */
const OG_IMAGE: Record<Locale, string> = { zh: '/og-zh.png', en: '/og-en.png' }
const OG_LOCALE: Record<Locale, string> = { zh: 'zh_CN', en: 'en_US' }

function canonicalHref() {
  const origin = location.origin
  const path = location.pathname || '/'
  return `${origin}${path}`
}

/** 中文路径 + 英文路径 + x-default（指向中文），与预渲染产物保持一致 */
export function alternatesOf(pathname: string) {
  const zhPath = stripLocalePath(pathname || '/')
  return [
    { hreflang: 'zh-CN', path: zhPath },
    { hreflang: 'en', path: localizedPath(zhPath, 'en') },
    { hreflang: 'x-default', path: zhPath },
  ]
}

function meta(attr: 'property' | 'name', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`)
  if (!el) {
    el = document.createElement('meta')
    el.setAttribute(attr, key)
    document.head.appendChild(el)
  }
  el.content = content
}

function syncCanonical() {
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.rel = 'canonical'
    document.head.appendChild(link)
  }
  link.href = canonicalHref()
}

function syncAlternates() {
  for (const old of document.head.querySelectorAll('link[rel="alternate"][hreflang]'))
    old.remove()
  const origin = location.origin
  for (const alt of alternatesOf(location.pathname)) {
    const link = document.createElement('link')
    link.rel = 'alternate'
    link.hreflang = alt.hreflang
    link.href = `${origin}${alt.path}`
    document.head.appendChild(link)
  }
}

/** 分享标签：语言与地址都跟着当前路由走，避免中英页共用一张中文卡片 */
function syncSocial(title: string, description: string) {
  const current = localeFromPath(location.pathname)
  const alternate: Locale = current === 'en' ? 'zh' : 'en'
  const image = `${location.origin}${OG_IMAGE[current]}`

  meta('property', 'og:type', 'website')
  meta('property', 'og:site_name', translate(current, 'site.title'))
  meta('property', 'og:locale', OG_LOCALE[current])
  meta('property', 'og:locale:alternate', OG_LOCALE[alternate])
  meta('property', 'og:title', title)
  meta('property', 'og:description', description)
  meta('property', 'og:url', canonicalHref())
  meta('property', 'og:image', image)
  meta('property', 'og:image:width', '1200')
  meta('property', 'og:image:height', '630')
  meta('property', 'og:image:alt', title)
  meta('name', 'twitter:card', 'summary_large_image')
  meta('name', 'twitter:title', title)
  meta('name', 'twitter:description', description)
  meta('name', 'twitter:image', image)
  meta('name', 'twitter:image:alt', title)
}

export function applySeo(title: string, description?: string) {
  document.title = title
  let metaEl = document.head.querySelector<HTMLMetaElement>('meta[name="description"]')
  if (!metaEl) {
    metaEl = document.createElement('meta')
    metaEl.name = 'description'
    document.head.appendChild(metaEl)
  }
  const desc = description || metaEl.content
  if (description)
    metaEl.content = description
  syncCanonical()
  syncAlternates()
  syncSocial(title, desc)
}
