<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import type { SearchGroup, SearchHit } from '../data/match'
import { matchGroups, pathOfHit } from '../data/match'
import { loadSearchIndex, loadSetBodies } from '../data/search'
import type { PreviewIcon } from '../data/search'
import type { SetMeta } from '../data/types'
import { toSvg } from '../data/svg'
import { locale, localizedPath, t } from '../i18n'

/** 样式按钮文案：英文站优先用 labelEn，缺失时回落到中文标签 / 套名 */
function styleText(hit: SearchHit) {
  const label = locale.value === 'en' ? (hit.styleLabelEn ?? hit.styleLabel) : hit.styleLabel
  return label ?? hit.setName
}

const LIMIT = 24
const router = useRouter()

const root = ref<HTMLElement | null>(null)
const inputEl = ref<HTMLInputElement | null>(null)
const query = ref('')
const open = ref(false)
const loading = ref(false)
const active = ref(0)
const total = ref(0)
const results = ref<SearchGroup[]>([])
const previews = reactive(new Map<string, PreviewIcon>())

let metas: Map<string, SetMeta> | null = null
let hits: SearchHit[] = []
let debounceTimer: number | undefined
let requestId = 0

const activeId = computed(() => open.value && results.value.length ? `gsearch-opt-${active.value}` : undefined)

async function ensureIndex() {
  if (hits.length)
    return
  loading.value = true
  try {
    const index = await loadSearchIndex()
    metas = index.metas
    hits = index.hits
  }
  finally {
    loading.value = false
  }
}

function keyOf(hit: SearchHit) {
  return `${hit.prefix}:${hit.name}`
}

async function ensurePreviews(groups: SearchGroup[]) {
  const id = ++requestId
  const missing = [...new Set(groups.map(group => group.variants[0].prefix))]
    .filter(prefix => !previews.has(`${prefix}:`) && metas?.has(prefix))
  for (const prefix of missing) {
    const meta = metas?.get(prefix)
    if (!meta)
      continue
    const map = await loadSetBodies(meta)
    if (id !== requestId)
      return
    for (const [name, icon] of map)
      previews.set(`${prefix}:${name}`, icon)
  }
}

function runMatch() {
  if (!query.value.trim()) {
    close()
    return
  }
  const { groups, total: count } = matchGroups(hits, query.value, LIMIT, locale.value)
  results.value = groups
  total.value = count
  active.value = 0
  open.value = true
  ensurePreviews(groups).catch(() => {})
}

function close() {
  open.value = false
  results.value = []
  total.value = 0
  active.value = 0
}

function onInput() {
  active.value = 0
  window.clearTimeout(debounceTimer)
  debounceTimer = window.setTimeout(() => {
    // 空关键词不展开面板；有内容才（防抖后）展开
    if (!query.value.trim()) {
      close()
      return
    }
    if (!hits.length) {
      ensureIndex().then(runMatch).catch(() => {})
      return
    }
    runMatch()
  }, 120)
}

// 聚焦只预载索引，不展开面板
async function onFocus() {
  await ensureIndex().catch(() => {})
  if (query.value.trim())
    runMatch()
}

function previewOf(group: SearchGroup) {
  const hit = group.variants[0]
  const icon = previews.get(keyOf(hit))
  if (!icon)
    return ''
  return toSvg({ name: hit.name, body: icon.body }, { width: icon.width, height: icon.height }, { size: 20 })
}

function openGroup(group: SearchGroup, hit: SearchHit = group.variants[0]) {
  open.value = false
  query.value = ''
  results.value = []
  inputEl.value?.blur()
  router.push({ path: localizedPath(pathOfHit(hit), locale.value), query: { icon: hit.name } })
}

function clear() {
  query.value = ''
  close()
  inputEl.value?.focus()
}

function move(delta: number) {
  if (!results.value.length)
    return
  const next = (active.value + delta + results.value.length) % results.value.length
  active.value = next
  const el = document.getElementById(`gsearch-opt-${next}`)
  el?.scrollIntoView({ block: 'nearest' })
}

function onKeydown(event: KeyboardEvent) {
  if (event.key === 'ArrowDown') {
    event.preventDefault()
    move(1)
  }
  else if (event.key === 'ArrowUp') {
    event.preventDefault()
    move(-1)
  }
  else if (event.key === 'Enter') {
    const group = results.value[active.value]
    if (group) {
      event.preventDefault()
      openGroup(group)
    }
  }
  else if (event.key === 'Escape') {
    close()
    inputEl.value?.blur()
  }
}

function onDocumentDown(event: MouseEvent) {
  if (!root.value?.contains(event.target as Node))
    open.value = false
}

function onDocumentKey(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
    event.preventDefault()
    inputEl.value?.focus()
    inputEl.value?.select()
  }
}

watch(query, (value) => {
  if (!value.trim())
    close()
})

onMounted(() => {
  document.addEventListener('mousedown', onDocumentDown)
  window.addEventListener('keydown', onDocumentKey)
})

onBeforeUnmount(() => {
  document.removeEventListener('mousedown', onDocumentDown)
  window.removeEventListener('keydown', onDocumentKey)
  window.clearTimeout(debounceTimer)
})
</script>

<template>
  <div ref="root" class="gsearch">
    <div class="gsearch-box">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <input
        ref="inputEl"
        v-model="query"
        class="gsearch-input"
        type="text"
        role="combobox"
        :aria-label="t('search.aria')"
        aria-controls="gsearch-list"
        aria-autocomplete="list"
        :aria-expanded="open"
        :aria-activedescendant="activeId"
        :placeholder="t('search.placeholder')"
        autocomplete="off"
        spellcheck="false"
        @focus="onFocus"
        @input="onInput"
        @keydown="onKeydown"
      >
      <button
        v-if="query"
        class="gsearch-clear"
        type="button"
        :aria-label="t('search.clear')"
        @click="clear"
      >
        ×
      </button>
      <kbd v-else class="gsearch-kbd">Ctrl K</kbd>
    </div>

    <div v-if="open" id="gsearch-list" class="gsearch-panel" role="listbox" :aria-label="t('search.resultsAria')">
      <p v-if="loading" class="gsearch-note">
        {{ t('search.loading') }}
      </p>
      <p v-else-if="!results.length" class="gsearch-note">
        {{ t('search.empty', { query }) }}
      </p>
      <template v-else>
        <p class="gsearch-meta">
          {{ t('search.total', { n: total }) }}<template v-if="total > results.length">{{ t('search.shown', { n: results.length }) }}</template>
        </p>
        <ul class="gsearch-list">
          <li
            v-for="(group, index) in results"
            :id="`gsearch-opt-${index}`"
            :key="group.key"
            role="option"
            :aria-selected="index === active"
            class="gsearch-item"
            :class="{ 'is-active': index === active }"
            @mousemove="active = index"
            @mousedown.prevent="openGroup(group)"
          >
            <span class="icon-box light gsearch-icon" v-html="previewOf(group)" />
            <span class="gsearch-name">{{ group.label }}</span>
            <span class="gsearch-set">{{ group.setName }}</span>
            <span v-if="group.variants.length > 1" class="gsearch-styles">
              <button
                v-for="variant in group.variants"
                :key="variant.prefix"
                type="button"
                class="gsearch-style"
                :title="t('search.openIn', { name: variant.setName })"
                @mousedown.stop.prevent="openGroup(group, variant)"
              >
                {{ styleText(variant) }}
              </button>
            </span>
          </li>
        </ul>
      </template>
    </div>
  </div>
</template>
