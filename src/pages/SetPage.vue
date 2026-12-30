<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { ChunkFile, IconEntry, IndexFile, SetMeta, SetSummary } from '../data/types'
import { loadChunk, loadIndex, loadMeta, peekIndex } from '../data/manifest'
import { labelText } from '../data/labels'
import { scaleStrokeWidths, toSvg } from '../data/svg'
import { applySeo } from '../seo'
import IconDetail from '../components/IconDetail.vue'
import { locale, localizedPath, t } from '../i18n'

const props = defineProps<{ prefix: string, style?: string, category?: string }>()
const route = useRoute()
const router = useRouter()

/** 从 L1 索引里定位当前路由对应的套：家族样式优先按 family + style 匹配 */
function pickSet(index: IndexFile): SetSummary | undefined {
  if (props.style) {
    const byStyle = index.sets.find(s => s.family === props.prefix && s.style?.slug === props.style)
    if (byStyle)
      return byStyle
  }
  return index.sets.find(s => s.prefix === props.prefix) ?? index.sets.find(s => s.family === props.prefix)
}

/** 同家族的样式套（按 order 排序），用于工具栏的线形 / 面形 / 双色页签 */
function pickSiblings(index: IndexFile, found: SetSummary): SetSummary[] {
  return found.family
    ? index.sets.filter(s => s.family === found.family).sort((a, b) => (a.style?.order ?? 0) - (b.style?.order ?? 0))
    : []
}

// 首页已经加载过 L1：首帧就用已知的套信息渲染标题、工具栏与占位网格，不再先闪一屏「正在加载」
const cachedIndex = peekIndex()
const initialSet = cachedIndex ? pickSet(cachedIndex) ?? null : null

const set = ref<SetSummary | null>(initialSet)
const siblings = ref<SetSummary[]>(cachedIndex && initialSet ? pickSiblings(cachedIndex, initialSet) : [])
const meta = ref<SetMeta | null>(null)
const icons = ref<Record<string, Omit<IconEntry, 'name'>>>({})
const query = ref('')
const error = ref('')

// 图标尺寸与视图：只改 CSS 变量 / class，不重建列表、不重新请求
const VIEW_KEY = 'dyicons_view_mode'
const TILE_STEP = 8
type ViewMode = 'list' | 'grid'
// 两种视图各自的尺寸区间与默认值：列表偏大（带名称），网格偏小（纯图标、更密）
const RANGES: Record<ViewMode, { min: number, max: number, fallback: number, key: string }> = {
  list: { min: 48, max: 160, fallback: 104, key: 'dyicons_tile_size_list' },
  grid: { min: 32, max: 96, fallback: 48, key: 'dyicons_tile_size_grid' },
}

// 描边宽度：以原始宽度为 1 倍做等比缩放，0.5–2 倍、0.25 一档
const STROKE_KEY_PREFIX = 'dyicons_stroke_'
const STROKE_MIN = 0.5
const STROKE_MAX = 2
const STROKE_STEP = 0.25

/** 按套前缀读取描边偏好；与尺寸偏好分开存储，互不影响 */
function readStroke(prefix?: string): number {
  if (!prefix)
    return 1
  try {
    const raw = Number(localStorage.getItem(STROKE_KEY_PREFIX + prefix))
    if (!Number.isFinite(raw) || raw <= 0)
      return 1
    const clamped = Math.min(STROKE_MAX, Math.max(STROKE_MIN, raw))
    return Math.round(clamped / STROKE_STEP) * STROKE_STEP
  }
  catch {
    return 1
  }
}

/** 0.5 / 1.25 这类倍数去掉多余的 0，输出到滑杆右侧；也用于 CSS 变量，保留 3 位以免小数宽度被截断 */
function formatStroke(value: number) {
  return String(Math.round(value * 1000) / 1000)
}

function readViewMode(): ViewMode {
  try {
    return localStorage.getItem(VIEW_KEY) === 'grid' ? 'grid' : 'list'
  }
  catch {
    return 'list'
  }
}

function readSize(mode: ViewMode): number {
  const { min, max, fallback, key } = RANGES[mode]
  try {
    const raw = Number(localStorage.getItem(key))
    if (!Number.isFinite(raw) || raw <= 0)
      return fallback
    const clamped = Math.min(max, Math.max(min, raw))
    return Math.round(clamped / TILE_STEP) * TILE_STEP
  }
  catch {
    return fallback
  }
}

const viewMode = ref<ViewMode>(readViewMode())
const listSize = ref(readSize('list'))
const gridSize = ref(readSize('grid'))
const strokeScale = ref(readStroke(initialSet?.prefix))

const tileMin = computed(() => RANGES[viewMode.value].min)
const tileMax = computed(() => RANGES[viewMode.value].max)

const tileSize = computed({
  get: () => (viewMode.value === 'list' ? listSize.value : gridSize.value),
  set: (value: number) => {
    if (viewMode.value === 'list')
      listSize.value = value
    else
      gridSize.value = value
  },
})

function persist(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  }
  catch {
    // 隐私模式下写入失败不影响使用
  }
}

watch(listSize, value => persist(RANGES.list.key, String(value)))
watch(gridSize, value => persist(RANGES.grid.key, String(value)))
watch(viewMode, value => persist(VIEW_KEY, value))

// 描边：切换套时读取该套自己的偏好；拖动时写回该套的 key，不影响尺寸偏好
watch(() => set.value?.prefix, (prefix) => {
  strokeScale.value = readStroke(prefix)
})
watch(strokeScale, (value) => {
  const prefix = set.value?.prefix
  if (prefix)
    persist(STROKE_KEY_PREFIX + prefix, String(value))
})

/** 套级描边标记：L1 的套信息先到（切换套时立即正确），L2 meta 作为兜底 */
const strokeInfo = computed(() => set.value?.stroke ?? meta.value?.stroke)
const canStroke = computed(() => !!strokeInfo.value)
const strokeMode = computed(() => strokeInfo.value?.mode ?? 'single')
/** 滑杆读数，例如 1×、1.5× */
const strokeText = computed(() => `${formatStroke(strokeScale.value)}×`)
/** 单一宽度套：CSS 变量直接给出当前绝对宽度，网格里不需要改 body */
const strokeCssWidth = computed(() => {
  const info = strokeInfo.value
  if (!info || info.mode !== 'single')
    return null
  return formatStroke((info.widths[0] ?? 1) * strokeScale.value)
})
const gridStyle = computed(() => {
  const style: Record<string, string> = { '--tile': `${tileSize.value}px` }
  if (strokeCssWidth.value !== null)
    style['--stroke-w'] = strokeCssWidth.value
  return style
})

/** 多宽度套：逐元素按原始宽度等比缩放（解析结果有缓存），单一宽度套交给 CSS 变量 */
function tileSvg(name: string) {
  const icon = icons.value[name]
  if (!icon)
    return ''
  const body = strokeMode.value === 'multi' && strokeScale.value !== 1
    ? scaleStrokeWidths(icon.body, strokeScale.value)
    : icon.body
  return toSvg({ name, ...icon, body }, defaults.value, { size: 28 })
}

const viewModes: ViewMode[] = ['grid', 'list']

function setViewMode(mode: ViewMode) {
  viewMode.value = mode
}

// radiogroup 的左右方向键切换
function onViewKeydown(event: KeyboardEvent, mode: ViewMode) {
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
    return
  event.preventDefault()
  const next: ViewMode = mode === 'grid' ? 'list' : 'grid'
  viewMode.value = next
  const target = (event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(`[data-view="${next}"]`)
  target?.focus()
}

/** 当前分类 slug（路径段），空串表示查看整个套/样式。
 *  有样式维度的套分类在第三段；分类模式的套（只有一层分类）分类直接落在第二段 */
const categorySlug = computed(() => {
  if (props.category)
    return props.category
  return set.value && !set.value.style ? (props.style ?? '') : ''
})
const activeCategory = computed(() => meta.value?.categories?.find(c => c.slug === categorySlug.value))

/** 分类展示名：中文用 categoryLabels，英文用其英文映射（缺省时回落到目录名派生名） */
function categoryName(category: { name: string, nameEn?: string }) {
  return locale.value === 'en' ? (category.nameEn ?? category.name) : category.name
}

/** 样式展示名：英文站优先用 labelEn（缺省回落到中文标签） */
function styleName(style: { label: string, labelEn?: string }) {
  return locale.value === 'en' ? (style.labelEn ?? style.label) : style.label
}

/** 图标展示名：中文站取 zh、英文站取 en，缺失时回退文件名 */
function labelOf(name: string) {
  return labelText(meta.value?.labels?.[name], name, locale.value)
}

/** 按分类分组后的可见图标；无分类的套退化为单一分组。分类路由下只显示该分类 */
const groups = computed(() => {
  const m = meta.value
  if (!m)
    return []
  const q = query.value.trim().toLowerCase()
  const keep = (name: string) => {
    if (!q)
      return true
    const label = m.labels?.[name]
    const hay = [name, label?.zh, label?.en, label?.original, ...(label?.aliases ?? [])]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return hay.includes(q)
  }
  const source = m.categories?.length
    ? m.categories.map(c => ({ name: categoryName(c), slug: c.slug, icons: c.icons.filter(keep) }))
    : [{ name: '', slug: '', icons: m.names.filter(keep) }]
  const visible = categorySlug.value ? source.filter(g => g.slug === categorySlug.value) : source
  return visible.filter(g => g.icons.length)
})

const showHeadings = computed(() => !!meta.value?.categories?.length)
const matchCount = computed(() => groups.value.reduce((n, g) => n + g.icons.length, 0))

/** 首次加载占位瓦片数量：直接取 L1 里已知的总数，占位网格与真实网格同尺寸同列宽 */
const skeletonCount = computed(() => set.value?.total ?? 0)

const selected = computed<IconEntry | null>(() => {
  const name = route.query.icon
  if (typeof name !== 'string' || !meta.value)
    return null
  const entry = icons.value[name]
  if (!entry)
    return null
  return { name, ...entry }
})

const defaults = computed(() => ({
  width: meta.value?.width ?? set.value?.width ?? 24,
  height: meta.value?.height ?? set.value?.height ?? 24,
}))

/** 规范路径：家族套用 /set/<family>/<style>[/<category>]/，普通套用 /set/<prefix>/（带尾斜杠，命中预渲染文件） */
function pathOf(target: SetSummary, category = categorySlug.value) {
  const base = target.family && target.style
    ? `/set/${target.family}/${target.style.slug}/`
    : `/set/${target.prefix}/`
  return category ? `${base}${category}/` : base
}

const normalize = (path: string) => path.replace(/\/+$/, '') || '/'

/** 样式页签：带上当前选中的图标名，切换后同名图标仍在时详情卡保持打开，找不到时自动关闭 */
function stylePath(target: SetSummary) {
  const path = localizedPath(pathOf(target), locale.value)
  return selected.value ? { path, query: { icon: selected.value.name } } : path
}

function selectIcon(name: string) {
  router.replace({ query: { ...route.query, icon: name } })
}

function onTileClick(name: string, event: MouseEvent) {
  selectIcon(name)
  // 鼠标点选（detail > 0）后主动收起焦点：ESC 关掉详情时瓦片不会残留焦点圈；
  // 键盘 Enter/Space 触发的 click detail 为 0，保留 :focus-visible 的焦点指示
  if (event.detail > 0)
    (event.currentTarget as HTMLElement).blur()
}

function closeDetail() {
  const next = { ...route.query }
  delete next.icon
  router.replace({ query: next })
}

/** 当前可见图标按分组顺序拍平，作为左右方向键的切换顺序 */
const flatNames = computed(() => groups.value.flatMap(group => group.icons))

function stepIcon(step: number) {
  const names = flatNames.value
  const index = names.indexOf(selected.value?.name ?? '')
  if (index < 0)
    return
  selectIcon(names[(index + step + names.length) % names.length])
}

/** 详情打开时左右方向键切换图标；输入框、已处理过方向键的控件（视图切换、代码格式页签）不拦截 */
function onDetailArrow(event: KeyboardEvent) {
  if (!selected.value || event.defaultPrevented)
    return
  if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')
    return
  if (event.altKey || event.ctrlKey || event.metaKey)
    return
  const el = event.target as HTMLElement | null
  const tag = el?.tagName
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el?.isContentEditable)
    return
  event.preventDefault()
  stepIcon(event.key === 'ArrowRight' ? 1 : -1)
}

onMounted(() => window.addEventListener('keydown', onDetailArrow))
onBeforeUnmount(() => window.removeEventListener('keydown', onDetailArrow))

async function load() {
  // 只有在没有可显示内容时（首次进入 / 上次加载失败）才清空；样式、套之间切换保留当前网格，
  // 避免内容先消失再出现造成的闪白
  const first = !meta.value
  if (first) {
    icons.value = {}
    meta.value = null
  }
  error.value = ''
  try {
    const index = await loadIndex()
    const found = pickSet(index)
    if (!found) {
      throw new Error(props.style
        ? t('set.notFoundStyle', { prefix: props.prefix, style: props.style })
        : t('set.notFoundSet', { prefix: props.prefix }))
    }

    set.value = found
    siblings.value = pickSiblings(index, found)

    // 把 /set/omnis-line、/set/omnis 这类写法收敛到规范路径，避免同一内容多个 URL
    const canonical = localizedPath(pathOf(found), locale.value)
    if (normalize(route.path) !== normalize(canonical))
      await router.replace({ path: canonical, query: route.query })

    // 先在本地聚合新数据，再一次性替换 meta 与图标：两者同时生效，图标区不会出现空瓦片
    const m = await loadMeta(found.meta)
    const nextIcons: Record<string, Omit<IconEntry, 'name'>> = {}
    for (const chunkRef of m.chunks) {
      const chunk: ChunkFile = await loadChunk(chunkRef.file)
      Object.assign(nextIcons, chunk.icons)
    }
    meta.value = m
    icons.value = nextIcons

    // 分类段不存在时回落到套 / 样式页（分类模式的套，分类段落在第二段）
    const rawCategory = props.category ?? (!found.style ? props.style : undefined)
    if (rawCategory && m.categories?.length && !m.categories.some(c => c.slug === rawCategory))
      await router.replace({ path: localizedPath(pathOf(found, ''), locale.value), query: route.query })
  }
  catch (e) {
    error.value = e instanceof Error ? e.message : String(e)
  }
}

watch([set, meta, () => props.category, locale], () => {
  if (!set.value)
    return
  const name = set.value.name
  const cat = activeCategory.value ? categoryName(activeCategory.value) : undefined
  const total = meta.value?.total ?? set.value.total
  const title = cat
    ? t('seo.cat.title', { cat, name, site: t('site.title') })
    : t('seo.set.title', { name, site: t('site.title') })
  const description = cat
    ? t('seo.cat.desc', { name, cat, n: matchCount.value || total, list: (activeCategory.value?.icons ?? []).slice(0, 8).join(', ') })
    : t('seo.set.desc', {
        name,
        total,
        cats: meta.value?.categories?.length
          ? t('seo.set.cats', {
              n: meta.value.categories.length,
              list: meta.value.categories.map(c => categoryName(c)).join(', '),
            })
          : '',
      })
  applySeo(title, description)
}, { immediate: true })

onMounted(load)
watch(() => [props.prefix, props.style], load)
</script>

<template>
  <div class="container">
    <div v-if="error" class="notice error">
      {{ error }} · <router-link :to="localizedPath('/')">
        {{ t('common.backHome') }}
      </router-link>
    </div>

    <div v-else-if="!set" class="notice">
      {{ t('set.loading', { prefix }) }}
    </div>

    <template v-else>
      <div class="set-header">
        <div>
          <div class="crumb">
            <router-link :to="localizedPath('/')">
              {{ t('set.crumbLibraries') }}
            </router-link>
            <template v-if="set.family && set.style">
              / <span>{{ set.familyName ?? set.family }}</span>
              / <span>{{ styleName(set.style) }}</span>
              <template v-if="activeCategory"> / <span>{{ categoryName(activeCategory) }}</span></template>
            </template>
            <template v-else-if="set.categoryCount">
              / <span>{{ set.familyName ?? set.name }}</span>
              <template v-if="activeCategory"> / <span>{{ categoryName(activeCategory) }}</span></template>
            </template>
            <template v-else>
              / {{ set.prefix }}
            </template>
          </div>
          <div class="set-title-row">
            <h1>{{ set.name }}</h1>
            <div class="set-title-meta">
              <span>{{ activeCategory ? t('set.count', { n: activeCategory.icons.length }) : t('set.count', { n: meta?.total ?? set.total }) }}</span>
              <span class="badge">{{ set.license.title }}</span>
              <span v-if="set.author?.name">{{ set.author.name }}</span>
            </div>
          </div>
        </div>
      </div>

      <!-- 工具栏：左侧类型胶囊（线形 / 面形 / 双色），右侧视图切换 + 尺寸滑杆 + 搜索框 -->
      <div class="set-toolbar">
        <nav v-if="siblings.length > 1" class="style-tabs" :aria-label="t('set.styleTabsAria')">
          <router-link
            v-for="item in siblings"
            :key="item.prefix"
            :to="stylePath(item)"
            class="style-tab"
            :class="{ 'is-active': item.prefix === set.prefix }"
            :aria-current="item.prefix === set.prefix ? 'page' : undefined"
          >
            {{ item.style ? styleName(item.style) : item.name }}
            <span class="style-tab-count">{{ item.total }}</span>
          </router-link>
        </nav>

        <div class="toolbar-right">
          <div class="view-toggle" role="radiogroup" :aria-label="t('set.viewAria')">
            <button
              v-for="mode in viewModes"
              :key="mode"
              type="button"
              role="radio"
              class="view-btn"
              :class="{ 'is-active': viewMode === mode }"
              :data-view="mode"
              :aria-checked="viewMode === mode"
              :tabindex="viewMode === mode ? 0 : -1"
              @click="setViewMode(mode)"
              @keydown="onViewKeydown($event, mode)"
            >
              {{ mode === 'grid' ? 'Grid' : 'List' }}
            </button>
          </div>

          <div class="size-control">
            <span class="size-label">{{ t('set.size') }}</span>
            <input
              id="tile-size"
              :key="viewMode"
              v-model.number="tileSize"
              class="size-range"
              type="range"
              :min="tileMin"
              :max="tileMax"
              :step="TILE_STEP"
              :aria-label="t('set.sizeAria', { min: tileMin, max: tileMax })"
              :aria-valuetext="t('set.sizeValue', { n: tileSize })"
            >
            <output class="size-value" for="tile-size">{{ tileSize }}px</output>
          </div>

          <div v-if="canStroke" class="size-control stroke-control">
            <span class="size-label">{{ t('set.stroke') }}</span>
            <input
              id="stroke-width"
              v-model.number="strokeScale"
              class="size-range"
              type="range"
              :min="STROKE_MIN"
              :max="STROKE_MAX"
              :step="STROKE_STEP"
              :aria-label="t('set.strokeAria', { min: STROKE_MIN, max: STROKE_MAX, step: STROKE_STEP })"
              :aria-valuetext="t('set.strokeValue', { n: formatStroke(strokeScale) })"
            >
            <output class="size-value" for="stroke-width">{{ strokeText }}</output>
          </div>

          <input
            v-model="query"
            class="search"
            type="search"
            :placeholder="t('set.searchPlaceholder')"
          >
        </div>
      </div>

      <div v-if="activeCategory" class="category-back">
        <router-link :to="localizedPath(pathOf(set, ''))">
          {{ t('set.backToAll', { name: set.name }) }}
        </router-link>
      </div>

      <div class="layout">
        <div class="grid-col">
          <div
            class="grid"
            :class="{ 'view-grid': viewMode === 'grid', 'stroke-css': canStroke && strokeMode === 'single' }"
            :style="gridStyle"
          >
            <template v-if="meta">
              <template v-for="group in groups" :key="group.slug || 'all'">
                <h2 v-if="showHeadings" class="grid-group-title">
                  <router-link v-if="group.slug && group.slug !== categorySlug" :to="localizedPath(pathOf(set, group.slug))">
                    {{ group.name }}
                  </router-link>
                  <span v-else>{{ group.name }}</span>
                  <span class="grid-group-count">{{ group.icons.length }}</span>
                </h2>
                <button
                  v-for="name in group.icons"
                  :key="name"
                  class="tile"
                  :class="{ active: selected?.name === name }"
                  :title="labelOf(name)"
                  @click="onTileClick(name, $event)"
                >
                  <span
                    class="icon-box light"
                    v-html="tileSvg(name)"
                  />
                  <span class="tile-name">{{ labelOf(name) }}</span>
                </button>
              </template>
            </template>
            <!-- 数据未就绪：用同尺寸占位瓦片撑住网格高度，避免整页从一屏文字跳到几千像素 -->
            <template v-else>
              <div v-for="i in skeletonCount" :key="`skeleton-${i}`" class="tile tile-skeleton" aria-hidden="true" />
            </template>
          </div>
        </div>

        <IconDetail
          v-if="selected"
          :icon="selected"
          :label="labelOf(selected.name)"
          :set="set"
          :defaults="defaults"
          :stroke-scale="canStroke ? strokeScale : 1"
          @close="closeDetail"
        />
      </div>

      <p v-if="meta && !matchCount" class="notice">
        {{ t('set.empty', { query }) }}
      </p>
    </template>
  </div>
</template>
