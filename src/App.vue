<script setup lang="ts">
import { nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import GlobalSearch from './components/GlobalSearch.vue'
import logoUrl from './assets/logo.svg'
import { locale, localizedPath, persistLocale, stripLocalePath, t } from './i18n'

type Theme = 'light' | 'dark'

function applyTheme(next: Theme) {
  theme.value = next
  document.documentElement.dataset.theme = next
}

// 与 index.html 的内联脚本保持同源：初始化时以 DOM 上的 data-theme 为准并回写一次，
// 保证按钮状态与实际配色永远一致。
const initial: Theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
const theme = ref<Theme>(initial)
document.documentElement.dataset.theme = initial

// 第三道保险：挂载后再读一次持久化值。个别环境（无痕/分区存储、内嵌 iframe）
// 在文档开始阶段读不到 cookie/localStorage，这里做几次延迟重试，用户手动切换后不再覆盖。
let userToggled = false

function syncThemeFromStorage() {
  if (userToggled)
    return
  const saved = readSavedTheme()
  if (saved && saved !== theme.value)
    applyTheme(saved)
}

onMounted(() => {
  syncThemeFromStorage()
  setTimeout(syncThemeFromStorage, 300)
  setTimeout(syncThemeFromStorage, 1000)
})

function readSavedTheme(): Theme | null {
  // localStorage 为准，cookie 仅作兜底（避免两端写入不同步时 cookie 覆盖新值）
  try {
    const saved = localStorage.getItem('dyicons-theme')
    if (saved === 'dark' || saved === 'light')
      return saved
  }
  catch {
    // 忽略
  }
  try {
    const matched = document.cookie.match(/(?:^|; )dyicons_theme=(dark|light)/)
    if (matched)
      return matched[1] as Theme
  }
  catch {
    // 忽略
  }
  return null
}

function persistTheme(next: Theme) {
  try {
    localStorage.setItem('dyicons-theme', next)
  }
  catch {
    // 隐私模式下写入失败时忽略
  }
  try {
    const secure = location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `dyicons_theme=${next}; path=/; max-age=31536000; SameSite=Lax${secure}`
  }
  catch {
    // 忽略
  }
}

function toggleTheme() {
  userToggled = true
  applyTheme(theme.value === 'light' ? 'dark' : 'light')
  persistTheme(theme.value)
}

// ---------- 语言切换 ----------
// 同一页面的语言版本只差 /en 前缀，切换后停在当前页面；选择记入本地存储，下次从根路径进入时沿用。
const route = useRoute()
const router = useRouter()

function switchLocale() {
  const target = locale.value === 'zh' ? 'en' : 'zh'
  persistLocale(target)
  // 语言状态交给路由守卫统一设置：先于 DOM 更新，且此时地址已切到目标语言，
  // 页面里的 canonical / hreflang 也用新地址重写。
  router.push({
    path: localizedPath(stripLocalePath(route.path), target),
    query: route.query,
    hash: route.hash,
  })
}

// ---------- 返回顶部 ----------
// 滚动超过阈值才出现；点击平滑回到顶部。整站只在 App 挂一次，所有路由共用。
const SHOW_AFTER = 320
const showBackTop = ref(false)
/** 底部吸附详情卡（.detail-dock）打开时按钮需要抬高的距离 */
const dockLift = ref(0)
let syncFrame = 0

/** 滚动、DOM 变化、窗口尺寸变化都收敛到这里，每帧最多同步一次 */
function syncBackTop() {
  if (syncFrame)
    return
  syncFrame = requestAnimationFrame(() => {
    syncFrame = 0
    showBackTop.value = window.scrollY > SHOW_AFTER

    const dock = document.querySelector<HTMLElement>('.detail-dock')
    if (!dock) {
      dockLift.value = 0
      return
    }
    const rect = dock.getBoundingClientRect()
    // 卡片整体不在视口内（已随内容滚走）时不抬高
    if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
      dockLift.value = 0
      return
    }
    // 抬到卡片上沿之上，同时留 88px 余量，保证按钮本身始终留在视口内
    dockLift.value = Math.round(Math.max(0, Math.min(window.innerHeight - rect.top, window.innerHeight - 88)))
  })
}

function backToTop() {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}

let bodyObserver: MutationObserver | undefined

onMounted(() => {
  syncBackTop()
  window.addEventListener('scroll', syncBackTop, { passive: true })
  window.addEventListener('resize', syncBackTop)
  // 详情卡随选中图标挂载/卸载、高度也会变（切换代码格式、出现提示条），统一由 DOM 变化触发重新测量
  bodyObserver = new MutationObserver(syncBackTop)
  bodyObserver.observe(document.body, { childList: true, subtree: true, characterData: true })
})

onUnmounted(() => {
  window.removeEventListener('scroll', syncBackTop)
  window.removeEventListener('resize', syncBackTop)
  bodyObserver?.disconnect()
  cancelAnimationFrame(syncFrame)
})

// 路由切换后滚动位置可能被浏览器复位，需要重新判断显隐
watch(() => route.fullPath, () => nextTick(syncBackTop))
</script>

<template>
  <header class="topbar">
    <div class="topbar-inner">
      <router-link :to="localizedPath('/')" class="brand">
        <span class="logo-mark" aria-hidden="true">
          <img class="logo-img" :src="logoUrl" alt="" width="24" height="24" />
        </span>
        <span class="wordmark">{{ t('brand.name') }}</span>
      </router-link>

      <nav class="nav">
        <router-link :to="localizedPath('/')" class="nav-link" exact-active-class="is-active">
          {{ t('nav.home') }}
        </router-link>
        <router-link :to="localizedPath('/collections/')" class="nav-link">
          {{ t('nav.libraries') }}
        </router-link>
      </nav>

      <div class="topbar-actions">
        <GlobalSearch />

        <button
          class="theme-toggle"
          type="button"
          :aria-label="theme === 'light' ? t('theme.toDark') : t('theme.toLight')"
          :title="theme === 'light' ? t('theme.toDark') : t('theme.toLight')"
          @click="toggleTheme"
        >
          <svg v-if="theme === 'light'" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
          <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
          </svg>
          <span>{{ theme === 'light' ? t('theme.dark') : t('theme.light') }}</span>
        </button>

        <button
          class="lang-toggle"
          type="button"
          :aria-label="locale === 'zh' ? t('lang.switchToEn') : t('lang.switchToZh')"
          :title="locale === 'zh' ? t('lang.switchToEn') : t('lang.switchToZh')"
          :lang="locale === 'zh' ? 'en' : 'zh-CN'"
          @click="switchLocale"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="9" />
            <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9s1.3-6.4 3.8-9Z" />
          </svg>
          <span class="lang-label-full">{{ locale === 'zh' ? t('lang.english') : t('lang.chinese') }}</span>
          <span class="lang-label-short" aria-hidden="true">{{ locale === 'zh' ? 'EN' : '中' }}</span>
        </button>
      </div>
    </div>
  </header>

  <main class="page">
    <router-view />
  </main>

  <footer class="footer">
    <div class="footer-inner">
      <div class="footer-brand">
        <div class="brand brand-static">
          <span class="logo-mark" aria-hidden="true">
            <img class="logo-img" :src="logoUrl" alt="" width="24" height="24" />
          </span>
          <span class="wordmark">{{ t('brand.name') }}</span>
        </div>
        <p class="muted">{{ t('footer.tagline') }}</p>
      </div>

      <div class="footer-col">
        <h6>{{ t('footer.browse') }}</h6>
        <router-link :to="localizedPath('/collections/')">
          {{ t('footer.allLibraries') }}
        </router-link>
        <router-link :to="{ path: localizedPath('/'), hash: '#sets' }">
          {{ t('footer.homeSets') }}
        </router-link>
      </div>

      <div class="footer-col">
        <h6>{{ t('footer.about') }}</h6>
        <router-link :to="localizedPath('/usage/')">
          {{ t('footer.usage') }}
        </router-link>
        <span class="muted">{{ t('footer.noDirectLink') }}</span>
        <span class="muted">{{ t('footer.license') }}</span>
      </div>
    </div>

    <nav class="footer-links" :aria-label="t('footer.friends')">
      <a href="https://dyqn.com" target="_blank" rel="noopener">{{ t('footer.friends.youth') }}</a>
      <span aria-hidden="true">·</span>
      <a href="https://s.dyqn.com" target="_blank" rel="noopener">{{ t('footer.friends.search') }}</a>
      <span aria-hidden="true">·</span>
      <a href="https://flags.dyqn.com" target="_blank" rel="noopener">{{ t('footer.friends.flags') }}</a>
    </nav>

    <div class="copyright">
      {{ t('footer.copyright') }}
    </div>
  </footer>

  <button
    class="back-to-top"
    :class="{ 'is-visible': showBackTop }"
    :style="{ '--backtop-lift': `${dockLift}px` }"
    type="button"
    :aria-label="t('backtop.label')"
    :title="t('backtop.label')"
    :tabindex="showBackTop ? 0 : -1"
    :aria-hidden="!showBackTop"
    @click="backToTop"
  >
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" />
    </svg>
  </button>
</template>
