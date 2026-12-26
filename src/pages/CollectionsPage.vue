<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { IndexFile } from '../data/types'
import { loadIndex } from '../data/manifest'
import { buildCards } from '../data/cards'
import { toSvg } from '../data/svg'
import { applySeo } from '../seo'
import { locale, localizedPath, t } from '../i18n'

const index = ref<IndexFile | null>(null)
const error = ref('')
const query = ref('')

const cards = computed(() => buildCards(index.value?.sets ?? []))
const total = computed(() => cards.value.reduce((n, c) => n + c.total, 0))

/** 客户端筛选：匹配图标库名或 prefix，不发任何请求 */
const visible = computed(() => {
  const q = query.value.trim().toLowerCase()
  if (!q)
    return cards.value
  return cards.value.filter(card =>
    card.name.toLowerCase().includes(q) || card.prefix.toLowerCase().includes(q),
  )
})

onMounted(async () => {
  try {
    index.value = await loadIndex()
  }
  catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
})

watch([cards, locale], () => {
  if (!cards.value.length)
    return
  applySeo(
    t('seo.collections.title', { site: t('site.title') }),
    t('seo.collections.desc', { sets: cards.value.length, icons: total.value }),
  )
}, { immediate: true })
</script>

<template>
  <div class="container">
    <div v-if="error" class="notice error">
      {{ t('common.loadError', { error }) }}
    </div>

    <div v-else-if="!index" class="notice">
      {{ t('common.loading') }}
    </div>

    <template v-else>
      <section class="libraries">
        <p class="eyebrow">
          Icon Libraries
        </p>
        <div class="section-head">
          <h1 class="heading-lg">{{ t('collections.heading') }}</h1>
          <span class="muted">{{ t('collections.meta', { sets: cards.length, icons: total }) }}</span>
        </div>

        <div class="libraries-toolbar">
          <input
            v-model="query"
            class="search"
            type="search"
            :placeholder="t('collections.filterPlaceholder')"
            :aria-label="t('collections.filterAria')"
          >
          <span class="muted">{{ visible.length }} / {{ cards.length }}</span>
        </div>

        <div class="set-grid">
          <router-link
            v-for="card in visible"
            :key="card.key"
            class="card"
            :to="localizedPath(card.link)"
          >
            <div class="card-preview">
              <span
                v-for="sample in card.samples"
                :key="sample.name"
                class="icon-box light"
                v-html="toSvg(sample, { width: card.width, height: card.height }, { size: 26 })"
              />
            </div>
            <div class="card-body">
              <div class="card-title">
                <strong>{{ card.name }}</strong>
                <span class="badge">{{ card.license }}</span>
              </div>
              <span class="muted">
                {{ card.prefix }} · {{ t('card.total', { n: card.total }) }}<template v-if="card.styles.length"> · {{ t('card.styles', { n: card.styles.length, list: card.styles.map(s => locale === 'en' ? (s.labelEn ?? s.label) : s.label).join(' / ') }) }}</template><template v-else-if="card.categories"> · {{ t('card.categories', { n: card.categories }) }}</template>
              </span>
            </div>
          </router-link>
        </div>

        <p v-if="!visible.length" class="notice">
          {{ t('collections.empty', { query }) }}
        </p>
      </section>
    </template>
  </div>
</template>
