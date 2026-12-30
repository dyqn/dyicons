/**
 * 站点文案字典：中文为默认语言，英文一一对应。
 * 图标套名、图标名等源数据不翻译，只有界面文案走这里。
 *
 * 这个文件同时被浏览器端（src/i18n/index.ts）与构建期预渲染（scripts/prerender.ts）引用，
 * 因此不能依赖 Vue 或任何浏览器 API。
 */

export type Locale = 'zh' | 'en'

export type MessageParams = Record<string, string | number>

const zh: Record<string, string> = {
  // 品牌与导航
  'brand.name': '多元图标',
  /** 站点标题：页面 title、og:title、JSON-LD 的站点名统一用它 */
  'site.title': '多元图标 - 免费 SVG 图标资源平台',
  'nav.home': '首页',
  'nav.libraries': '图标库',
  'nav.usage': '用法',

  // 主题与语言切换
  'theme.toDark': '切换到深色模式',
  'theme.toLight': '切换到浅色模式',
  'theme.dark': '深色',
  'theme.light': '浅色',
  'lang.english': 'English',
  'lang.chinese': '中文',
  'lang.switchToEn': '切换到英文',
  'lang.switchToZh': '切换到简体中文',
  'backtop.label': '返回顶部',

  // 通用状态
  'common.loading': '正在加载图标数据…',
  'common.loadError': '数据加载失败：{error}',
  'common.backHome': '返回首页',

  // 页脚
  'footer.tagline': '多元图标是一个高质量的免费 SVG 图标资源平台，为设计师和开发者提供一站式图标服务。',
  'footer.browse': '浏览',
  'footer.allLibraries': '全部图标库',
  'footer.homeSets': '首页图标库区块',
  'footer.about': '说明',
  'footer.usage': '用法',
  'footer.noDirectLink': '不提供单图标外链',
  'footer.license': '图标版权归各图标库作者所有',
  'footer.friends': '友情链接',
  'footer.friends.youth': '多元青年',
  'footer.friends.search': '多元搜索',
  'footer.friends.flags': '矢量国旗下载',
  'footer.copyright': '© 2026 多元图标',

  // 首页
  'home.badge': '免费SVG 图标资源库',
  'home.word1': '多元',
  'home.word2': '图标',
  'home.sub': '免费在线浏览 {total} 枚高质量 SVG 图标，支持按名称搜索',
  'home.browse': '浏览图标库',
  'home.usage': '查看用法',
  'home.setsTitle': '图标库',
  'home.setsCount': '{n} 个图标库',
  'home.allLibraries': '全部图标库',

  // 卡片元信息
  'card.total': '{n} 枚',
  'card.styles': '{n} 种样式（{list}）',
  'card.categories': '{n} 个分类',

  // 全部图标库页
  'collections.heading': '全部图标库',
  'collections.meta': '{sets} 个图标库 · {icons} 枚图标',
  'collections.filterPlaceholder': '按名称或 prefix 筛选图标库…',
  'collections.filterAria': '筛选图标库',
  'collections.empty': '没有匹配“{query}”的图标库。',

  // 用法页
  'usage.lead': '本站只有浏览、复制与下载三种事可做，没有账号、没有接口、也不提供单个图标的外链地址。下面按操作说明在哪儿做、会得到什么。',
  'usage.s1': '1. 找到想要的图标',
  'usage.s1a': '<strong>顶栏搜索</strong>：输入图标名（支持部分匹配），下拉里会列出图标预览、名称与所属图标库；同一图标有多种样式时，右侧会出现「线形 / 面形 / 双色」这类按钮，点哪个就进哪个样式。↑/↓ 选择、Enter 打开、Esc 关闭。',
  'usage.s1b': '<strong>全部图标库页</strong>（顶栏「图标库」）：一页列出所有图标库，输入框可按图标库名或 prefix 过滤。',
  'usage.s1c': '<strong>图标库内搜索</strong>：进入某个图标库后，右上角输入框按图标名过滤当前库。',
  'usage.s1d': '<strong>类型与分类</strong>：有多个样式的库（如 Omnis、UX Flows）顶部有类型切换；带分类的库（如 Stockholm）按分类平铺，分类标题可点进单独的分类页。',
  'usage.s2': '2. 调整图标大小与视图',
  'usage.s2a': '<strong>尺寸滑杆</strong>：图标库页面工具栏里的滑杆实时改变瓦片尺寸——列表视图 48–160px、网格视图 32–96px，步进 8px，拖动即时生效，不会重新加载数据。',
  'usage.s2b': '<strong>Grid / List</strong>：同一位置的分段控件切换视图。列表显示图标与名称，网格只显示图标、排得更密。',
  'usage.s2c': '<strong>记住选择</strong>：尺寸与视图会保存在浏览器本地，刷新页面或切换图标库后保持不变。',
  'usage.s3': '3. 复制 SVG 或图标 id',
  'usage.s3a': '点击任意图标，右侧详情面板里有「<strong>复制 SVG</strong>」：得到完整的 <code>&lt;svg&gt;…&lt;/svg&gt;</code>，宽高默认 24，带 <code>viewBox</code>，并在开头附带一行来源与许可证注释（如 <code>&lt;!-- Icon from Geometrica --&gt;</code>）。',
  'usage.s3b': '「<strong>复制 id</strong>」得到形如 <code>stockholm:Bitcoin</code> 的标识（<code>图标库:图标名</code>），方便在团队内部引用。',
  'usage.s3c': '详情卡右侧有 <strong>代码区</strong>：可切换 <code>SVG</code> / <code>React</code> / <code>Vue</code> / <code>CSS</code>，右上角「<strong>复制</strong>」复制当前格式的完整代码。',
  'usage.s3d': '复制到的源码可以直接粘进 HTML 或组件模板里内联使用；需要指定别的大小时改外层 <code>width</code>/<code>height</code> 即可，<code>viewBox</code> 不要动，否则图形会被裁切。',
  'usage.s4': '4. 下载单个 SVG',
  'usage.s4a': '同一个详情面板里的「<strong>下载 SVG</strong>」会把当前图标存成 <code>图标库-图标名.svg</code>（例如 <code>omnis-line-Bell.svg</code>），内容与复制的源码一致，同样带许可证注释。',
  'usage.s4b': '下载后的文件可以直接作为 <code>&lt;img src="…"&gt;</code> 或 <code>background-image</code> 使用；也可以拖进设计工具。',
  'usage.s4c': '本站不提供单个图标的外链地址，所以不能直接写 <code>&lt;img src="https://…/图标.svg"&gt;</code>——需要先把文件下载到项目里。',
  'usage.s4d': '一次只能下载当前这一枚，没有打包下载。',
  'usage.s5': '5. 颜色与尺寸',
  'usage.s5a': '图标颜色写在 SVG 源码里（多为固定 <code>fill</code> 值，例如 <code>#333333</code>）。站内没有换色面板；需要换色时，把复制或下载的源码里对应的 <code>fill</code> 改成目标色即可。',
  'usage.s5b': '原图尺寸显示在详情面板的「尺寸」一行（例如 <code>24 × 24</code>）；非正方形图标按各自宽高渲染，不会被拉伸。',
  'usage.s5c': '显示大小与原始尺寸无关：复制/下载的源码固定按 24 输出，改 <code>width</code>/<code>height</code> 就能放大缩小。',
  'usage.s6': '6. 浅色与深色',
  'usage.s6a': '顶栏右侧的按钮可在浅色与深色之间切换，整站（含图标瓦片底板、代码块、详情面板）都有对应配色。',
  'usage.s6b': '图标本身的颜色不随主题变化，浅色深色下看到的是同一份源码。',
  'usage.continue': '继续浏览：',
  'usage.backHome': '返回首页',

  // 图标库（套 / 样式 / 分类）页
  'set.loading': '正在加载 {prefix}…',
  'set.notFoundStyle': '没有找到样式 "{prefix}/{style}"',
  'set.notFoundSet': '没有找到图标库 "{prefix}"',
  'set.crumbLibraries': '图标库',
  'set.count': '{n} 枚',
  'set.styleTabsAria': '图标类型',
  'set.viewAria': '图标视图',
  'set.size': '图标大小',
  'set.sizeAria': '图标大小，{min} 到 {max} 像素，步进 8',
  'set.sizeValue': '{n} 像素',
  'set.stroke': '描边',
  'set.strokeAria': '描边宽度，{min} 到 {max} 倍，步进 {step}',
  'set.strokeValue': '{n} 倍',
  'set.searchPlaceholder': '在该图标库内搜索图标名…',
  'set.backToAll': '← 查看全部 {name}',
  'set.empty': '没有匹配“{query}”的图标。',

  // 图标详情卡
  'detail.dialog': '图标详情',
  'detail.close': '关闭',
  'detail.copyId': '复制图标 id：{id}',
  'detail.copiedId': '已复制图标 id',
  'detail.copySvg': '复制 SVG',
  'detail.copiedSvg': '已复制 SVG',
  'detail.downloadSvg': '下载 SVG',
  'detail.downloadPng': '下载 PNG',
  'detail.copyFailed': '复制失败，请手动选择文本',
  'detail.formatAria': '代码格式',
  'detail.codeAria': '{format} 代码',
  'detail.copyAria': '复制 {format} 代码',
  'detail.copiedFormat': '已复制 {format} 代码',
  'detail.copy': '复制',
  'detail.downloaded': '已下载 {file}',
  'detail.pngFailed': 'PNG 生成失败，请改用 SVG',
  'detail.cssComment': '{name}：用 mask 让颜色跟随 currentColor',

  // 顶栏搜索
  'search.placeholder': '搜索图标',
  'search.aria': '搜索图标',
  'search.clear': '清空搜索',
  'search.resultsAria': '图标搜索结果',
  'search.loading': '正在加载图标索引…',
  'search.empty': '没有匹配「{query}」的图标',
  'search.total': '找到 {n} 个结果',
  'search.shown': '，显示前 {n} 个',
  'search.openIn': '在 {name} 中查看',

  // SEO：页面标题与 description
  'seo.home.title': '{site}',
  'seo.home.desc': '免费在线下载高质量 SVG 图标，支持中英文搜索，包含 Lucide、Tabler、Phosphor、Heroicons、Remix Icons、Ionicons 等热门图标库',
  'seo.collections.title': '全部图标库 - {site}',
  'seo.collections.desc': '共 {sets} 个图标库、{icons} 枚自建 SVG 图标，支持按名称筛选，点击进入图标库查看全部图标。',
  'seo.usage.title': '用法 - {site}',
  'seo.usage.desc': '站内如何查找、预览、复制 SVG、复制图标 id 与下载单个 SVG；以及图标大小、视图切换与浅色深色主题的用法说明。',
  'seo.set.title': '{name} 图标 - {site}',
  'seo.set.desc': '{name} 共 {total} 枚 SVG 图标{cats}，可在线预览、复制源码或下载。',
  'seo.set.cats': '，包含 {list} 等 {n} 个分类',
  'seo.cat.title': '{cat} · {name} 图标 - {site}',
  'seo.cat.desc': '{name} 的 {cat} 分类共 {n} 枚 SVG 图标，含 {list} 等，可在线预览、复制源码或下载。',

  // 预渲染静态正文
  'seo.body.homeLead': '免费 SVG 图标资源库，构建期生成数据，站内查看 / 复制 / 下载，共 {n} 枚。',
  'seo.body.browseLibraries': '浏览图标库（全部图标库列表）',
  'seo.body.collectionsLead': '共 {sets} 个图标库、{icons} 枚图标。',
  'seo.body.setLead': '{name} 共 {n} 枚图标。',
  'seo.body.license': '许可证：{name}。',
  'seo.body.styles': '类型',
  'seo.body.otherCategories': '该样式下的其他分类',
  'seo.body.categoryLead': '{name} 的 {cat} 分类共 {n} 枚图标。',
  'seo.body.setLink': '{name}（{n} 枚）',
}

const en: Record<string, string> = {
  'brand.name': 'Dyicons',
  'site.title': 'Dyicons - Free SVG Icon Library',
  'nav.home': 'Home',
  'nav.libraries': 'Libraries',
  'nav.usage': 'Usage',

  'theme.toDark': 'Switch to dark mode',
  'theme.toLight': 'Switch to light mode',
  'theme.dark': 'Dark',
  'theme.light': 'Light',
  'lang.english': 'English',
  'lang.chinese': '中文',
  'lang.switchToEn': 'Switch to English',
  'lang.switchToZh': 'Switch to Simplified Chinese',
  'backtop.label': 'Back to top',

  'common.loading': 'Loading icon data…',
  'common.loadError': 'Failed to load data: {error}',
  'common.backHome': 'Back to home',

  'footer.tagline': 'Dyicons is a high-quality free SVG icon resource platform, offering designers and developers a one-stop icon service.',
  'footer.browse': 'Browse',
  'footer.allLibraries': 'All libraries',
  'footer.homeSets': 'Libraries on the home page',
  'footer.about': 'About',
  'footer.usage': 'Usage',
  'footer.noDirectLink': 'No direct links to single icons',
  'footer.license': 'Icon copyright belongs to each library author',
  'footer.friends': 'Links',
  'footer.friends.youth': 'Duoyuan Youth',
  'footer.friends.search': 'Duoyuan Search',
  'footer.friends.flags': 'Flag Vectors',
  'footer.copyright': '© 2026 Dyicons',

  'home.badge': 'Free SVG icon library',
  'home.word1': 'SVG',
  'home.word2': 'Icons',
  'home.sub': 'Browse {total} high-quality SVG icons for free, with search by name',
  'home.browse': 'Browse libraries',
  'home.usage': 'How to use',
  'home.setsTitle': 'Icon libraries',
  'home.setsCount': '{n} libraries',
  'home.allLibraries': 'All libraries',

  'card.total': '{n} icons',
  'card.styles': '{n} styles ({list})',
  'card.categories': '{n} categories',

  'collections.heading': 'All libraries',
  'collections.meta': '{sets} libraries · {icons} icons',
  'collections.filterPlaceholder': 'Filter libraries by name or prefix…',
  'collections.filterAria': 'Filter libraries',
  'collections.empty': 'No libraries match “{query}”.',

  'usage.lead': 'There are only three things to do here: browse, copy and download. No accounts, no API, and no direct link to a single icon. Each section below explains where to do something and what you get.',
  'usage.s1': '1. Find the icon you need',
  'usage.s1a': '<strong>Header search</strong>: type an icon name (partial matches work) and the dropdown lists preview, name and library. When an icon exists in several styles, buttons such as “Line / Solid / Two-tone” appear on the right — pick one to open that style. Use ↑/↓ to move, Enter to open and Esc to close.',
  'usage.s1b': '<strong>All libraries page</strong> (the “Libraries” item in the header): every library on one page, with a field that filters by library name or prefix.',
  'usage.s1c': '<strong>Search inside a library</strong>: once inside a library, the field at the top right filters icon names in that library.',
  'usage.s1d': '<strong>Styles and categories</strong>: libraries with several styles (Omnis, UX Flows) have style tabs at the top; libraries with categories (Stockholm) are laid out by category, and each category heading links to its own page.',
  'usage.s2': '2. Adjust icon size and view',
  'usage.s2a': '<strong>Size slider</strong>: the slider in the library toolbar resizes tiles live — 48–160px in list view, 32–96px in grid view, in 8px steps. Dragging applies instantly without reloading data.',
  'usage.s2b': '<strong>Grid / List</strong>: the segmented control switches views. List shows icon and name, grid shows icons only and packs them tighter.',
  'usage.s2c': '<strong>Remembered</strong>: size and view are stored in your browser and survive reloads and library switches.',
  'usage.s3': '3. Copy the SVG or the icon id',
  'usage.s3a': 'Click any icon, then use <strong>Copy SVG</strong> in the details panel to get the complete <code>&lt;svg&gt;…&lt;/svg&gt;</code> with 24×24 defaults, a <code>viewBox</code> and a leading source and license comment (e.g. <code>&lt;!-- Icon from Geometrica --&gt;</code>).',
  'usage.s3b': '<strong>Copy id</strong> gives an identifier such as <code>stockholm:Bitcoin</code> (<code>library:icon</code>) that is handy for internal references.',
  'usage.s3c': 'The <strong>code panel</strong> on the right of the details card switches between <code>SVG</code> / <code>React</code> / <code>Vue</code> / <code>CSS</code>; <strong>Copy</strong> at its top right copies the full snippet in the current format.',
  'usage.s3d': 'Paste the source straight into HTML or a component template; change <code>width</code>/<code>height</code> on the root to resize, and leave <code>viewBox</code> alone or the artwork gets clipped.',
  'usage.s4': '4. Download a single SVG',
  'usage.s4a': '<strong>Download SVG</strong> in the same panel saves the current icon as <code>library-icon.svg</code> (e.g. <code>omnis-line-Bell.svg</code>); the content matches the copied source and keeps the license comment.',
  'usage.s4b': 'The file works directly as <code>&lt;img src="…"&gt;</code> or a <code>background-image</code>, and can be dragged into design tools.',
  'usage.s4c': 'There are no direct links to single icons, so <code>&lt;img src="https://…/icon.svg"&gt;</code> will not work — download the file into your project first.',
  'usage.s4d': 'Only the current icon can be downloaded; there is no bulk download.',
  'usage.s5': '5. Color and size',
  'usage.s5a': 'Color lives in the SVG source (usually a fixed <code>fill</code> such as <code>#333333</code>). There is no color picker here; change the matching <code>fill</code> in the copied or downloaded source instead.',
  'usage.s5b': 'The original size is shown in the details panel (e.g. <code>24 × 24</code>); non-square icons keep their own width and height and are never stretched.',
  'usage.s5c': 'Display size is independent of the original size: copied or downloaded source is emitted at 24 by default, and <code>width</code>/<code>height</code> scale it up or down.',
  'usage.s6': '6. Light and dark',
  'usage.s6a': 'The button at the top right switches between light and dark; the whole site (tile backgrounds, code blocks, details panel) has matching colors.',
  'usage.s6b': 'Icon colors do not follow the theme — light and dark show the same source.',
  'usage.continue': 'Keep browsing:',
  'usage.backHome': 'Back to home',

  'set.loading': 'Loading {prefix}…',
  'set.notFoundStyle': 'Style "{prefix}/{style}" was not found',
  'set.notFoundSet': 'Library "{prefix}" was not found',
  'set.crumbLibraries': 'Libraries',
  'set.count': '{n} icons',
  'set.styleTabsAria': 'Icon styles',
  'set.viewAria': 'Icon view',
  'set.size': 'Icon size',
  'set.sizeAria': 'Icon size, {min} to {max} pixels, step 8',
  'set.sizeValue': '{n} pixels',
  'set.stroke': 'Stroke',
  'set.strokeAria': 'Stroke width, {min} to {max} times, step {step}',
  'set.strokeValue': '{n} times',
  'set.searchPlaceholder': 'Search icon names in this library…',
  'set.backToAll': '← View all {name}',
  'set.empty': 'No icons match “{query}”.',

  'detail.dialog': 'Icon details',
  'detail.close': 'Close',
  'detail.copyId': 'Copy icon id: {id}',
  'detail.copiedId': 'Icon id copied',
  'detail.copySvg': 'Copy SVG',
  'detail.copiedSvg': 'SVG copied',
  'detail.downloadSvg': 'Download SVG',
  'detail.downloadPng': 'Download PNG',
  'detail.copyFailed': 'Copy failed, please select the text manually',
  'detail.formatAria': 'Code format',
  'detail.codeAria': '{format} code',
  'detail.copyAria': 'Copy {format} code',
  'detail.copiedFormat': '{format} code copied',
  'detail.copy': 'Copy',
  'detail.downloaded': 'Downloaded {file}',
  'detail.pngFailed': 'PNG export failed, please use SVG',
  'detail.cssComment': '{name}: masked so the color follows currentColor',

  'search.placeholder': 'Search icons',
  'search.aria': 'Search icons',
  'search.clear': 'Clear search',
  'search.resultsAria': 'Icon search results',
  'search.loading': 'Loading icon index…',
  'search.empty': 'No icons match “{query}”',
  'search.total': '{n} results found',
  'search.shown': ', showing the first {n}',
  'search.openIn': 'View in {name}',

  'seo.home.title': '{site}',
  'seo.home.desc': 'Download high-quality SVG icons for free, with Chinese and English search, including popular icon libraries such as Lucide, Tabler, Phosphor, Heroicons, Remix Icons and Ionicons.',
  'seo.collections.title': 'All libraries - {site}',
  'seo.collections.desc': '{sets} libraries with {icons} self-hosted SVG icons. Filter by name and open any library to browse every icon.',
  'seo.usage.title': 'Usage - {site}',
  'seo.usage.desc': 'How to find and preview icons, copy SVG or icon ids, download a single SVG, and adjust icon size, view mode and light or dark theme.',
  'seo.set.title': '{name} icons - {site}',
  'seo.set.desc': '{name} has {total} SVG icons{cats}, ready to preview, copy or download.',
  'seo.set.cats': ', including {n} categories such as {list}',
  'seo.cat.title': '{cat} · {name} icons - {site}',
  'seo.cat.desc': 'The {cat} category of {name} has {n} SVG icons, including {list}, ready to preview, copy or download.',

  'seo.body.homeLead': 'A free SVG icon library with build-time generated data; browse, copy and download on site. {n} icons in total.',
  'seo.body.browseLibraries': 'Browse libraries (full list)',
  'seo.body.collectionsLead': '{sets} libraries, {icons} icons in total.',
  'seo.body.setLead': '{name} has {n} icons.',
  'seo.body.license': 'License: {name}.',
  'seo.body.styles': 'Styles',
  'seo.body.otherCategories': 'Other categories in this library',
  'seo.body.categoryLead': 'The {cat} category of {name} holds {n} icons.',
  'seo.body.setLink': '{name} ({n} icons)',
}

export const messages: Record<Locale, Record<string, string>> = { zh, en }

/** 用 {name} 占位符做插值；缺参数时保留原占位符，方便发现漏配 */
export function interpolate(template: string, params?: MessageParams) {
  if (!params)
    return template
  return template.replace(/\{(\w+)\}/g, (all, key: string) => (key in params ? String(params[key]) : all))
}

/** 取某语言的文案；英文缺失时回落到中文，键不存在时回落到键名 */
export function translate(locale: Locale, key: string, params?: MessageParams) {
  const text = messages[locale]?.[key] ?? messages.zh[key] ?? key
  return interpolate(text, params)
}
