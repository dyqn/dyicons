import type { RouteRecordRaw } from 'vue-router'
import { createRouter, createWebHistory } from 'vue-router'
import HomePage from './pages/HomePage.vue'
import CollectionsPage from './pages/CollectionsPage.vue'
import SetPage from './pages/SetPage.vue'
import UsagePage from './pages/UsagePage.vue'
import { EN_PREFIX, applyLocale, localeFromPath, readSavedLocale } from './i18n'

/**
 * 两套同构路由：中文走原路径（无前缀），英文统一加 /en 前缀。
 * 组件里取到的 params 完全一致，语言只由 meta.locale 决定。
 */
const pages: RouteRecordRaw[] = [
  { path: '/', name: 'home', component: HomePage },
  { path: '/collections', name: 'collections', component: CollectionsPage },
  { path: '/usage', name: 'usage', component: UsagePage },
  { path: '/set/:prefix/:style?/:category?', name: 'set', component: SetPage, props: true },
]

const routes: RouteRecordRaw[] = []
for (const page of pages) {
  routes.push({ ...page, meta: { ...page.meta, locale: 'zh' } })
  routes.push({
    ...page,
    path: page.path === '/' ? EN_PREFIX : `${EN_PREFIX}${page.path}`,
    name: `${String(page.name)}-en`,
    meta: { ...page.meta, locale: 'en' },
  })
}

routes.push(
  // 旧地址（改名前的 /libraries/）只做客户端重定向，不生成静态页
  { path: '/libraries', redirect: '/collections/' },
  { path: '/libraries/', redirect: '/collections/' },
  { path: `${EN_PREFIX}/libraries`, redirect: `${EN_PREFIX}/collections/` },
  { path: `${EN_PREFIX}/libraries/`, redirect: `${EN_PREFIX}/collections/` },
  { path: '/:pathMatch(.*)*', redirect: to => (localeFromPath(to.path) === 'en' ? `${EN_PREFIX}/` : '/') },
)

export const router = createRouter({
  history: createWebHistory(),
  routes,
})

let firstNavigation = true

router.beforeEach((to) => {
  const initial = firstNavigation
  firstNavigation = false

  // 记住语言：从站点根路径进入时按上次手动选择的语言跳转；
  // 直接访问其他不带前缀的地址仍按中文处理。
  if (initial && to.path === '/' && readSavedLocale() === 'en')
    return { path: `${EN_PREFIX}/`, query: to.query, hash: to.hash, replace: true }

  /**
   * 统一尾斜杠：预渲染产物是 dist/set/.../<路径>/index.html，
   * 只有带尾斜杠的地址才能被静态托管直接命中该文件（否则会落到 SPA 回退的首页）。
   */
  if (to.path !== '/' && !to.path.endsWith('/'))
    return { path: `${to.path}/`, query: to.query, hash: to.hash, replace: true }
})

// 语言跟随地址：每次导航稳定后同步 <html lang> 与文案语言
router.afterEach((to) => {
  applyLocale(to.meta.locale === 'en' ? 'en' : 'zh')
})
