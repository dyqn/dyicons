/**
 * 客户端多语言入口：语言状态 + 文案函数 + 路径工具。
 *
 * 语言由路由决定（中文无前缀、英文 /en/ 前缀），用户手动切换时写入 localStorage / cookie，
 * 下次从首页根路径进入时按记忆的语言跳转；直接访问任意不带前缀的深层地址仍是中文。
 */
import { ref } from 'vue'
import type { Locale, MessageParams } from './messages'
import { translate } from './messages'
import { EN_PREFIX, localeFromPath, localizedPath as localizedPathOf, stripLocalePath } from './paths'

export { EN_PREFIX, localeFromPath, stripLocalePath }
export type { Locale, MessageParams }

const STORAGE_KEY = 'dyicons-lang'
const COOKIE_KEY = 'dyicons_lang'

/** 当前语言；默认中文 */
export const locale = ref<Locale>('zh')

/** 模板 / 计算属性里直接调用即可，读取 locale 会自动建立响应依赖 */
export function t(key: string, params?: MessageParams) {
  return translate(locale.value, key, params)
}

/** 站内链接按当前语言加前缀（不传 locale 时取当前语言） */
export function localizedPath(path: string, target: Locale = locale.value) {
  return localizedPathOf(path, target)
}

export function htmlLang(next: Locale) {
  return next === 'en' ? 'en' : 'zh-CN'
}

/** 切换语言状态（不写持久化，也不改地址） */
export function applyLocale(next: Locale) {
  locale.value = next
  if (typeof document !== 'undefined')
    document.documentElement.lang = htmlLang(next)
}

export function readSavedLocale(): Locale | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'zh')
      return saved
  }
  catch {
    // 隐私模式下读取失败时忽略
  }
  try {
    const matched = document.cookie.match(/(?:^|; )dyicons_lang=(zh|en)/)
    if (matched)
      return matched[1] as Locale
  }
  catch {
    // 忽略
  }
  return null
}

/** 用户主动切换时持久化，作为下次访问首页时的默认语言 */
export function persistLocale(next: Locale) {
  try {
    localStorage.setItem(STORAGE_KEY, next)
  }
  catch {
    // 忽略
  }
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `dyicons_lang=${next}; path=/; max-age=31536000; SameSite=Lax${secure}`
  }
  catch {
    // 忽略
  }
}
