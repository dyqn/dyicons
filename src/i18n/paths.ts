import type { Locale } from './messages'

/** 英文站点前缀：中文保持原有 URL（无前缀），英文统一走 /en/ */
export const EN_PREFIX = '/en'

/** 从路径判断语言：/en 或 /en/... 为英文，其余为中文 */
export function localeFromPath(path: string): Locale {
  return path === EN_PREFIX || path.startsWith(`${EN_PREFIX}/`) ? 'en' : 'zh'
}

/** 去掉 /en 前缀，得到该页面在中文站里的规范路径 */
export function stripLocalePath(path: string): string {
  if (path === EN_PREFIX)
    return '/'
  if (path.startsWith(`${EN_PREFIX}/`))
    return path.slice(EN_PREFIX.length) || '/'
  return path
}

/** 给中文规范路径加上目标语言前缀（中文原样返回） */
export function localizedPath(path: string, locale: Locale): string {
  const clean = path || '/'
  if (locale !== 'en')
    return clean
  return clean === '/' ? `${EN_PREFIX}/` : `${EN_PREFIX}${clean}`
}
