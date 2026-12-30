<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import type { IconEntry, IndexFile, SetSummary } from '../data/types'
import { loadIndex } from '../data/manifest'
import { buildCards } from '../data/cards'
import { toSvg } from '../data/svg'
import { applySeo } from '../seo'
import { locale, localizedPath, t } from '../i18n'

interface MarqueeIcon {
  icon: IconEntry
  width: number
  height: number
}

const index = ref<IndexFile | null>(null)
const error = ref('')
const marqueeIcons = ref<MarqueeIcon[]>([])

const total = computed(() => index.value?.sets.reduce((n, s) => n + s.total, 0) ?? 0)

/** 首页卡片：同一 family 的多个样式合并成一张卡（逻辑与 /collections/ 共用） */
const cards = computed(() => buildCards(index.value?.sets ?? []))

/**
 * 标题动效：一比一照 uiedsvg.com——标题分两段，未聚焦那段内联 filter: blur(5px)，
 * transition: filter 0.5s；JS 定时器交替切换焦点，选区框用 transition: all 跟随平移（原站无 @keyframes）。
 */
const heroWords = computed(() => [t('home.word1'), t('home.word2')])
const focus = ref(0)
const wordEls = ref<HTMLElement[]>([])
const box = ref({ x: 0, w: 0 })
let focusTimer: number | undefined

function measureBox() {
  const el = wordEls.value[focus.value]
  if (!el)
    return
  box.value = { x: el.offsetLeft - 8, w: el.offsetWidth + 16 }
}

/* hero 只在数据就绪后才渲染，索引到位后重新量一次选区框位置 */
watch(index, () => {
  nextTick(() => {
    measureBox()
    requestAnimationFrame(measureBox)
  })
})

/* 切换语言后标题文字长度变化，选区框需要重新测量 */
watch(locale, () => nextTick(measureBox))

/** 首页 SEO：切语言、数据到位都要同步 title / description 与 hreflang */
watch([index, locale], () => {
  if (!index.value)
    return
  applySeo(
    t('seo.home.title', { site: t('site.title') }),
    t('seo.home.desc'),
  )
}, { immediate: true })

/** 把全部图标均分成三行，行内容循环复用 */
const rows = computed(() => {
  const list = marqueeIcons.value
  if (!list.length)
    return []
  const per = Math.ceil(list.length / 3)
  return [0, 1, 2]
    .map(i => list.slice(i * per, (i + 1) * per))
    .filter(row => row.length > 0)
})

/** 滚动带步距 = 瓦片宽 60 + 右间距 32；时长按「图标数 × 步距 ÷ 58.7px 每秒」换算，改尺寸时视觉速度不变 */
const MARQUEE_STEP = 92
const MARQUEE_SPEED = 58.7

function rowDuration(count: number) {
  return `${((count * MARQUEE_STEP) / MARQUEE_SPEED).toFixed(1)}s`
}

function setDefaults(set: SetSummary) {
  return { width: set.width, height: set.height }
}

/** 装饰性滚动带只用 L1 内联样例（每套 16 枚），不再请求 L2/L3，首屏与卡片同帧 */
function loadMarqueeIcons() {
  if (!index.value)
    return
  const out: MarqueeIcon[] = []
  for (const set of index.value.sets) {
    for (const sample of set.samples) {
      // 名字加套前缀，避免不同套的同名图标产生重复 key
      out.push({
        icon: { name: `${set.prefix}/${sample.name}`, body: sample.body },
        width: sample.width ?? set.width,
        height: sample.height ?? set.height,
      })
    }
  }
  marqueeIcons.value = out
}

onMounted(async () => {
  nextTick(() => {
    measureBox()
    window.addEventListener('resize', measureBox)
  })
  focusTimer = window.setInterval(() => {
    focus.value = focus.value === 0 ? 1 : 0
    measureBox()
  }, 2000)

  try {
    index.value = await loadIndex()
  }
  catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
    return
  }
  loadMarqueeIcons()
})

onUnmounted(() => {
  if (focusTimer !== undefined)
    window.clearInterval(focusTimer)
  window.removeEventListener('resize', measureBox)
})
</script>

<template>
  <div v-if="error" class="notice error">
    {{ t('common.loadError', { error }) }}
  </div>

  <div v-else-if="!index" class="notice">
    {{ t('common.loading') }}
  </div>

  <template v-else>
    <!-- hero-band：规范中唯一允许出现颜色的区域 -->
    <div class="container">
      <section class="hero-band">
        <div class="hero-inner">
          <p class="hero-badge">
            <span class="hero-badge-dot" aria-hidden="true" />{{ t('home.badge') }}
          </p>
          <h1 class="hero-title" :aria-label="t('brand.name')">
            <span
              class="hero-box"
              aria-hidden="true"
              :style="{ transform: `translateX(${box.x}px)`, width: `${box.w}px` }"
            >
              <span class="c tl" /><span class="c tr" /><span class="c bl" /><span class="c br" />
            </span>
            <span
              v-for="(word, i) in heroWords"
              :key="word"
              :ref="(el) => { wordEls[i] = el as HTMLElement }"
              class="hero-word"
              :style="{ filter: `blur(${focus === i ? 0 : 5}px)`, transition: 'filter 0.5s' }"
            >{{ word }}</span>
          </h1>
          <p class="hero-sub">
            {{ t('home.sub', { total }) }}
          </p>
          <div class="hero-actions">
            <router-link class="pill pill-primary" :to="localizedPath('/collections/')">
              {{ t('home.browse') }} <span class="pill-arrow" aria-hidden="true">→</span>
            </router-link>
            <router-link class="pill pill-secondary" :to="localizedPath('/usage/')">
              {{ t('home.usage') }}
            </router-link>
          </div>
        </div>
      </section>
    </div>

    <!-- 图标滚动带：页面级区块，直接铺满 body 宽度（脱离 .container，不用 vw） -->
    <div class="hero-marquee" aria-hidden="true">
      <div
        v-for="(row, index) in rows"
        :key="index"
        class="marquee"
        :class="{ reverse: index % 2 === 1 }"
      >
        <div class="rail" :style="{ animationDuration: rowDuration(row.length) }">
          <template v-for="copy in 2" :key="copy">
            <span
              v-for="item in row"
              :key="item.icon.name"
              class="icon-box light marquee-tile"
              v-html="toSvg(item.icon, { width: item.width, height: item.height }, { size: 30 })"
            />
          </template>
        </div>
      </div>
    </div>

    <!-- 图标库列表（不含搜索与筛选） -->
    <div class="container">
      <section id="sets" class="section">
        <p class="eyebrow">
          Icon Libraries
        </p>
        <div class="section-head">
          <h2>{{ t('home.setsTitle') }}</h2>
          <span class="muted">{{ t('home.setsCount', { n: cards.length }) }}</span>
          <router-link :to="localizedPath('/collections/')" class="section-more">
            {{ t('home.allLibraries') }} <span class="pill-arrow" aria-hidden="true">→</span>
          </router-link>
        </div>

        <div class="set-grid">
          <router-link
            v-for="card in cards"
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
            <!-- 首页卡片：标题一行，其下为「徽标 · 数量 · 样式/分类」合并的一行（仅首页；/collections/ 保持原样） -->
            <div class="card-body">
              <div class="card-title">
                <strong>{{ card.name }}</strong>
              </div>
              <span class="muted">
                <span class="badge">{{ card.license }}</span> · {{ t('card.total', { n: card.total }) }}<template v-if="card.styles.length"> · {{ t('card.styles', { n: card.styles.length, list: card.styles.map(s => locale === 'en' ? (s.labelEn ?? s.label) : s.label).join(' / ') }) }}</template><template v-else-if="card.categories"> · {{ t('card.categories', { n: card.categories }) }}</template>
              </span>
            </div>
          </router-link>
        </div>
      </section>
    </div>
  </template>
</template>
