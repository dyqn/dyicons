import { createApp } from 'vue'
import App from './App.vue'
import { router } from './router'
import { applyLocale, localeFromPath } from './i18n'
import './style.css'

// 首次渲染前先按地址确定语言，避免英文页先渲染中文文案再纠正
applyLocale(localeFromPath(location.pathname))

// 兜底：若 index.html 的内联脚本未执行（例如某些环境限制存储），挂载前再应用一次；
// 默认始终是浅色。cookie 优先，其次 localStorage。
function readSavedTheme(): 'dark' | 'light' | null {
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
      return matched[1] as 'dark' | 'light'
  }
  catch {
    // 忽略
  }
  return null
}

const savedTheme = readSavedTheme()
if (savedTheme)
  document.documentElement.dataset.theme = savedTheme

createApp(App).use(router).mount('#app')
