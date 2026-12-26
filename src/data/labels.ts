import type { Locale } from '../i18n/messages'
import type { IconLabel } from './types'

/** 图标展示名：中文站取 zh、英文站取 en，缺失时回退文件名 */
export function labelText(label: IconLabel | undefined, name: string, locale: Locale) {
  const text = locale === 'en' ? label?.en : label?.zh
  return text?.trim() || name
}
