<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { IconEntry, SetSummary } from '../data/types'
import { licenseComment, toSvg } from '../data/svg'
import { t } from '../i18n'

const props = defineProps<{
  icon: IconEntry
  /** 当前语言的语义展示名，缺失时由父级回落到文件名 */
  label?: string
  set: SetSummary
  defaults: { width: number, height: number }
  /** 描边宽度倍数（1 = 原始宽度）；预览、源码、复制、下载共用 */
  strokeScale?: number
}>()

const emit = defineEmits<{ close: [] }>()

/** ESC 关闭详情：组件随选中状态挂载/卸载，所以监听只在弹窗打开期间存在。
 *  焦点在输入类元素里时不拦截，避免影响搜索框等自身的键盘行为。 */
function onKeydown(event: KeyboardEvent) {
  if (event.key !== 'Escape' || event.defaultPrevented)
    return
  const el = event.target as HTMLElement | null
  const tag = el?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable)
    return
  emit('close')
}
onMounted(() => window.addEventListener('keydown', onKeydown))
onUnmounted(() => window.removeEventListener('keydown', onKeydown))

const toast = ref('')
let timer: number | undefined

function flash(text: string) {
  toast.value = text
  window.clearTimeout(timer)
  timer = window.setTimeout(() => (toast.value = ''), 1600)
}

async function write(text: string, message: string) {
  const ok = await copyText(text)
  flash(ok ? message : t('detail.copyFailed'))
}

/** 优先 Clipboard API，失败时回退到隐藏 textarea + execCommand（无安全上下文或失焦时更可靠） */
async function copyText(text: string) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  }
  catch {
    // 继续走回退方案
  }
  try {
    const ta = document.createElement('textarea')
    ta.value = text
    ta.setAttribute('readonly', '')
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none'
    document.body.appendChild(ta)
    ta.select()
    const ok = document.execCommand('copy')
    ta.remove()
    return ok
  }
  catch {
    return false
  }
}

/** 与「复制 SVG」完全同源：同一份 toSvg 输出 */
const svgSource = computed(() => toSvg(props.icon, props.defaults, { size: 24, strokeScale: props.strokeScale }))
const license = computed(() => licenseComment(props.set.name, props.set.license, props.set.author))

const PASCAL = (name: string) => {
  const clean = name.replace(/[^a-zA-Z0-9]+/g, ' ').trim().split(/\s+/)
  const pascal = clean.map(w => w.charAt(0).toUpperCase() + w.slice(1)).join('')
  return /^[a-zA-Z]/.test(pascal) ? pascal : `Icon${pascal}`
}

/** svg 根标签属性拆成 键值对（用于 React/CSS 生成） */
function splitSvg(svg: string) {
  const m = svg.match(/^([\s\S]*?)(<svg\b[^>]*>)([\s\S]*)(<\/svg>\s*)$/)
  if (!m)
    return { head: '', attrs: '', inner: svg }
  const attrText = m[2].replace(/^<svg\b/, '').replace(/>$/, '')
  const attrs: Record<string, string> = {}
  for (const a of attrText.matchAll(/([\w:-]+)="([^"]*)"/g))
    attrs[a[1]] = a[2]
  return { head: m[1], attrs: attrText.trim(), inner: m[3] }
}

function camel(text: string) {
  return text.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase())
}

const snippets = computed(() => {
  const svg = svgSource.value.replace(license.value, '').trim()
  const { attrs, inner } = splitSvg(svg)
  const name = PASCAL(props.icon.name)
  const jsxAttrs = camel(attrs).replace(/(\w+)="([^"]*)"/g, (_, k: string, v: string) => `${k}="${v}"`)
  return {
    SVG: `${license.value}${svgSource.value}`.trim(),
    React: `export function ${name}Icon(props) {\n  return (\n    <svg ${jsxAttrs} {...props}>\n      ${inner.trim()}\n    </svg>\n  )\n}`,
    Vue: `<template>\n  <svg ${attrs}>\n    ${inner.trim()}\n  </svg>\n</template>`,
    CSS: `/* ${t('detail.cssComment', { name: props.icon.name })} */\n.${props.icon.name.replace(/[^a-zA-Z0-9]+/g, '-').toLowerCase()} {\n  display: inline-block;\n  width: 24px;\n  height: 24px;\n  background-color: currentColor;\n  mask: url("data:image/svg+xml,${encodeURIComponent(svg)}") center / contain no-repeat;\n}`,
  }
})

type Format = 'SVG' | 'React' | 'Vue' | 'CSS'
const formats: Format[] = ['React', 'Vue', 'CSS', 'SVG']
const format = ref<Format>('React')
const code = computed(() => snippets.value[format.value])

function onFormatKeydown(event: KeyboardEvent, index: number) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
    return
  event.preventDefault()
  const next = (index + (event.key === 'ArrowRight' ? 1 : formats.length - 1)) % formats.length
  format.value = formats[next]
  const el = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll<HTMLElement>('[role="tab"]')[next]
  el?.focus()
}

function onDownload() {
  const url = URL.createObjectURL(new Blob([svgSource.value], { type: 'image/svg+xml' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `${props.set.prefix}-${props.icon.name.replace(/[/\\?%*:|"<>]/g, '-')}.svg`
  a.click()
  URL.revokeObjectURL(url)
}

/** SVG → canvas 光栅化，输出 512px PNG（对齐参考站的下载尺寸），透明背景 */
async function onDownloadPng() {
  const fileName = `${props.set.prefix}-${props.icon.name.replace(/[/\\?%*:|"<>]/g, '-')}.png`
  const target = 512
  const vb = svgSource.value.match(/viewBox="([\d.\-\s]+)"/)
  const [, , vbW = '24', vbH = '24'] = vb ? vb[1].trim().split(/\s+/) : []
  const ratio = Number(vbW) / Number(vbH) || 1
  const w = ratio >= 1 ? target : Math.round(target * ratio)
  const h = ratio >= 1 ? Math.round(target / ratio) : target
  try {
    const img = new Image()
    img.decoding = 'sync'
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve()
      img.onerror = () => reject(new Error('SVG 解析失败'))
      img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgSource.value)}`
    })
    const canvas = document.createElement('canvas')
    canvas.width = w
    canvas.height = h
    const ctx = canvas.getContext('2d')
    if (!ctx)
      throw new Error('canvas 不可用')
    ctx.drawImage(img, 0, 0, w, h)
    const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/png'))
    if (!blob)
      throw new Error('PNG 生成失败')
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    a.click()
    URL.revokeObjectURL(url)
    flash(t('detail.downloaded', { file: fileName }))
  }
  catch {
    flash(t('detail.pngFailed'))
  }
}

const id = computed(() => `${props.set.prefix}:${props.icon.name}`)
</script>

<template>
  <div class="detail-dock">
    <div class="detail-card" role="dialog" :aria-label="t('detail.dialog')">
      <button class="detail-close" type="button" :aria-label="t('detail.close')" @click="emit('close')">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>

      <div class="detail-main">
        <div class="detail-head">
          <div class="detail-preview light" v-html="toSvg(icon, defaults, { size: 36, strokeScale })" />
          <div class="detail-title">
            <h2>{{ label || icon.name }}</h2>
            <p class="detail-facts">
              {{ set.name }} · {{ icon.name }} · {{ icon.width ?? defaults.width }}×{{ icon.height ?? defaults.height }} · {{ set.license.title }}
            </p>
            <button class="id" type="button" :aria-label="t('detail.copyId', { id })" @click="write(id, t('detail.copiedId'))">
              {{ id }}
            </button>
          </div>
        </div>

        <div class="detail-left-actions">
          <button class="btn primary" type="button" @click="write(svgSource, t('detail.copiedSvg'))">
            {{ t('detail.copySvg') }}
          </button>
          <button class="btn" type="button" @click="onDownload">
            {{ t('detail.downloadSvg') }}
          </button>
          <button class="btn" type="button" @click="onDownloadPng">
            {{ t('detail.downloadPng') }}
          </button>
        </div>
      </div>

      <div class="detail-code">
        <div class="code-tabs" role="tablist" :aria-label="t('detail.formatAria')">
          <button
            v-for="(f, i) in formats"
            :key="f"
            type="button"
            role="tab"
            class="code-tab"
            :class="{ 'is-active': format === f }"
            :aria-selected="format === f"
            :tabindex="format === f ? 0 : -1"
            @click="format = f"
            @keydown="onFormatKeydown($event, i)"
          >
            {{ f }}
          </button>
        </div>
        <div class="code-wrap">
          <pre class="code-block" :aria-label="t('detail.codeAria', { format })"><code>{{ code }}</code></pre>
          <button
            class="code-copy"
            type="button"
            :aria-label="t('detail.copyAria', { format })"
            :title="t('detail.copyAria', { format })"
            @click="write(code, t('detail.copiedFormat', { format }))"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <rect x="9" y="9" width="11" height="11" rx="2" />
              <path d="M5 15V5a2 2 0 0 1 2-2h10" />
            </svg>
            {{ t('detail.copy') }}
          </button>
        </div>
      </div>

      <p v-if="toast" class="toast" role="status">
        {{ toast }}
      </p>
    </div>
  </div>
</template>
