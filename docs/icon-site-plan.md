# DyIcons 定稿方案（上游 Iconify 全量 + 自有图标 · 纯静态）

> 定位：以 **Iconify 开源图标库全量数据**（296 套 / 626,980 枚 / 解包约 810 MiB）为基础，后期把自己的图标作为新 prefix 并入同一流水线；站点内可查看、复制、下载、改色，**不提供单个图标的外链地址**，**无服务器**。
>
> 部署拆两条线：**前端（几十 MB）→ EdgeOne Pages**，**图标数据（数百 MB）→ 腾讯云 COS + CDN**，前端按带版本前缀的路径取数。
>
> 本文档为定稿，仅描述方案，**不修改任何代码、配置或图标资源**。

---

## 0. 一页结论

| 维度 | 定稿 |
| --- | --- |
| 数据来源 | 上游 `@iconify/json`（或按套 `@iconify-json/*`）+ 本地 `icons/<prefix>/`，构建期合并为同一套结构与流水线 |
| 索引 | 仍是**三层**：L1 套级总索引 → L2 每套 `meta`（JSON）+ `names`（换行文本）→ L3 数据分片 |
| 分片粒度 | 每套独立；套内按 **约 1300 枚 / ≤1.8 MB** 切分（全量约 483 片） |
| 搜索 | 62.7 万枚规模：索引**按套分片 + Web Worker + 懒加载 + 渐进结果**，首屏 0 开销 |
| 数据托管 | COS 桶 + CDN，路径 `v/<dataVersion>/…` 不可变；只有 `version.json` 短缓存 |
| 前端托管 | EdgeOne Pages，`dist` 约 2–5 MB，仅发前端（数据发布不占 Pages 部署额度） |
| 缓存 | 数据文件 `hash` 文件名 + 1 年缓存；`version.json` `no-cache`；切换版本 = 覆盖 1 个对象 |
| 回滚 | 把 `version.json` 写回旧 `dataVersion`（旧目录保留），无需重新构建/部署前端 |
| 体积开关 | `ICON_SETS=all \| mdi,tabler,local-*` 白名单构建，用于控制体积/构建时长 |
| 待拍板 | 「安装」按钮口径（3 选 1，默认建议发 npm 包）；限制性许可证套是否下架（**不自行下架**） |

---

## 1. 现状与假设

### 1.1 只读检查

`d:\网站相关\dyqn\dyicons` 当前是**空目录**（含隐藏文件在内 0 个文件）：无 Git、无 `package.json`、无构建/部署配置、无 `.svg`、无页面。全新搭建，没有需要适配的历史实现。

### 1.2 数据假设

| 来源 | 位置/形态 | 说明 |
| --- | --- | --- |
| 上游 | npm 包 `@iconify/json`（全量）或按需若干 `@iconify-json/<prefix>` | 含 `collections.json`（每套 `info`：名称/作者/许可证/分类/标签/总数/hidden）与 `json/<prefix>.json`（图标数据） |
| 自有 | 仓库内 `icons/<prefix>/*.svg` + `_set.json` | **必须**提供显示名/分类/许可证/作者，与上游套同等处理 |

自有套的 `_set.json`：

```json
{
  "name": "DyIcons",
  "category": "UI / 24px",
  "license": { "title": "MIT", "spdx": "MIT", "url": "https://..." },
  "author": { "name": "dyqn", "url": "https://..." },
  "samples": ["arrow-left", "arrow-right"],
  "hidden": false
}
```

约束：`prefix` 全小写、只含 `a-z0-9-`，且**不得与上游套重名**（重名时构建失败，需改名或加前缀如 `dy-`）；图标名套内唯一。

### 1.3 若现状不符需要的适配（不做自动改造）

| 现状 | 影响 | 适配 |
| --- | --- | --- |
| 自有 SVG 平铺、无套目录 | 无法并入按套结构 | 建 `icons/<prefix>/` 子目录；否则只能单套 `local` |
| 缺 `_set.json` | 无许可证/分类 | 许可标记 `unknown` 并在页面提示；**不建议**在无许可声明时对外导出 |
| 目录名含大写/中文/空格 | URL 与缓存键异常 | 重命名为 slug，或在配置里维护映射表（人工确认） |
| 图标与上游同名同 prefix | 数据冲突 | 自有图标必须使用独立 prefix |

---

## 2. 数据来源与合并策略

### 2.1 统一后的「套信息」（归一化）

构建期把两个来源都归一化成同一结构，下游完全不区分来源：

```ts
interface SetInfo {
  prefix: string
  name: string
  total: number
  category?: string
  tags?: string[]
  palette?: boolean
  hidden?: boolean
  author?: { name: string, url?: string }
  license: { title: string, spdx?: string, url?: string }
  source: 'upstream' | 'local'   // 仅用于展示与构建报告，不进入前端数据
}
```

- 上游：读 `@iconify/json/collections.json` 的 `info` 字段；`license.spdx` 缺失时按 title 归一化（维护一张 `title → spdx` 映射表），仍无法判断则记 `unknown`。
- 自有：读 `_set.json`，字段缺失时回退（`name` ← 目录名、`license` ← `unknown`）并在构建报告里列出。
- `hidden: true` 的套（上游下架套）默认**不出现在列表**，但数据仍生成，保证旧链接/收藏可用。

### 2.2 白名单开关（体积控制）

```
ICON_SETS=all                       # 默认：296 套全量
ICON_SETS=mdi,tabler,logos,dy-*     # 白名单：按 prefix 精确匹配或通配
ICON_EXCLUDE_SETS=...               # 可选：排除指定套
```

- 白名单只影响 L1/L2/L3 的产物范围，构建报告会输出"实际套数/图标数/总体积"。
- 默认建议 `all`（站点定位是全量图标浏览器）；白名单用于构建时长受限、或先小范围上线时。

---

## 3. 数据结构与三层索引

### 3.1 图标数据（IconifyJSON，紧凑）

上游本身已是紧凑格式（根级默认宽高 + `aliases` 复用），本方案在此基础上再做：

1. **剥离元数据**：`categories`/`chars`/`info`/`themes` 不进 L3，只保留 `prefix` + 根级 `width/height/left/top` + `icons` + `aliases`。
2. **剔除 `hidden` 图标**（下架图标不生成数据，减小体积；如需保留可配置）。
3. **外链/脚本清洗**：删除 `<script>`、`<foreignObject>`、`on*`、外部 `href/xlink:href`（上游数据也做一遍，防脏数据内联 XSS）。
4. **自有 SVG 归一化**：提取 `viewBox` → 根级 `width/height`；去 `xmlns/class/id/style/data-*`；同 body 仅翻转/旋转的图标写 `aliases`。

单个分片文件（L3）示例：

```json
{
  "prefix": "mdi",
  "width": 24,
  "height": 24,
  "icons": {
    "home": { "body": "<path d=\"M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z\"/>" },
    "home-outline": { "body": "<path d=\"…\"/>" }
  },
  "aliases": {
    "house": { "parent": "home" }
  }
}
```

### 3.2 三层结构

| 层 | 文件 | 内容 | 体积（全量） | 何时加载 |
| --- | --- | --- | --- | --- |
| **L1** | `v/<ver>/index.<hash>.json` | 296 套的套级信息（prefix/name/total/category/license/author/width/height）+ 每套 3 枚样例 body + 该套 L2 文件名 | 0.8–1.0 MB（gzip 150–220 KB） | 首屏 |
| **L2a** | `v/<ver>/<set>/meta.<hash>.json` | `prefix`、根级宽高、`categories`、`chunks[]`（文件名 + 区间 + 数量）、`total` | 每套 2–8 KB | 进套 / 搜索 |
| **L2b** | `v/<ver>/<set>/names.<hash>.txt` | 图标名，**每行一个，顺序即分片顺序**（网格与搜索共用同一份） | 每套 20–140 KB；合计 ~12.5 MB（gzip ~3 MB） | 进套 / 搜索 |
| **L3** | `v/<ver>/<set>/<from>-<to>.<hash>.json` | 图标 body 分片 | 每片 ≤1.8 MB；合计 ~760–800 MB | 渲染该区间时 |
| 入口 | `version.json` | `{ buildId, dataVersion, index: "v/<ver>/index.<hash>.json" }` | <300 B | 每次启动（不缓存） |

> `names.txt` 用换行文本而非 JSON 数组：少掉引号/逗号约 15%，且 Worker 里 `split('\n')` 后可**直接用行号定位分片**（配合 `meta.chunks` 的 `from/to`），一份数据同时服务网格渲染与搜索索引，避免 icones 那种"一个大 meta 文件既装名字又装分类"的膨胀。

### 3.3 分片阈值（为什么是 1300 枚 / 1.8 MB）

- 全量平均 **1.35 KB/枚**（810 MiB / 626,980）→ 1300 枚 ≈ 1.75 MB。
- 上限约束：EdgeOne/COS 单文件 25 MiB 都远未触及；真正约束是 **CDN 智能压缩区间 256 B–2 MB**——超过 2 MB 的文件不会被自动 gzip，传输体积会明显变大。故分片按 ≤1.8 MB 设计。
- 结果：全量约 **483 片**；最大套（`material-symbols` 8.96 MB）≈ 6 片。

---

## 4. 构建流水线

### 4.1 步骤

```
prebuild: tsx scripts/build-data.ts
  1. 读取配置：ICON_SETS / ICON_EXCLUDE_SETS / 上次 build-manifest.json
  2. 载入上游：collections.json → 归一化 SetInfo；json/<prefix>.json → 图标/别名
  3. 载入自有：icons/<prefix>/*.svg + _set.json → 归一化（见 §3.1）
  4. 合并、校验（命名/冲突/缺 viewBox/空套/非法内容）→ 有错退出
  5. 逐套计算 contentHash（图标 body 排序后 hash）；未变化的套【跳过重建】
  6. 生成 L2a/L2b/L3，文件名带 hash；生成 L1 与 version.json
  7. 输出 build-manifest.json（每套 hash → 文件列表）与构建报告
     （套数/图标数/总体积/最大文件/压缩率/新增套/变更套/许可证分布）
build: vite build（dist 只含前端，数据不在其中）
```

### 4.2 增量构建

- `build-manifest.json`（提交到仓库，或存 COS）记录每套的 `contentHash` 与产物文件名。
- 本次 hash 与上次相同 → **跳过清洗/打包**，直接复用旧文件名（下次发布时 COS 侧用服务端 Copy 复用对象，不产生公网流量）。
- 上游升级（`npm i @iconify/json@latest`）后，通常只有少数套变化 → 只重建这些套。
- L1 每次都重建（很小），以更新指针。

### 4.3 产物清单

| 产物 | 数量（全量） | 命名 | 缓存 |
| --- | --- | --- | --- |
| `version.json` | 1 | 固定 | `no-cache`（或 60 s） |
| `index.<hash>.json` | 1 | hash | `max-age=31536000, immutable` |
| `<set>/meta.<hash>.json` | 296 | hash | 同上 |
| `<set>/names.<hash>.txt` | 296 | hash | 同上 |
| `<set>/<from>-<to>.<hash>.json` | ~483 | hash | 同上 |
| **合计** | **≈1,078 个对象** | | |

### 4.4 构建期校验

- prefix 与上游冲突、图标重名、`viewBox` 缺失、空套、`hidden` 套被白名单引用；
- 清洗后仍含 `<script>`/`on*`/外链；
- 套缺 `license` → 警告并列入报告；
- 单片 >1.8 MB 未分片、L1 超过 1.2 MB → 警告。

---

## 5. 目录结构

### 5.1 仓库

```
dyicons/
├─ icons/                          # 自有 SVG（后期补入）
│  └─ <prefix>/{*.svg, _set.json}
├─ scripts/
│  ├─ build-data.ts                # 合并、清洗、打包、索引、增量
│  ├─ publish-cos.ts               # 上传/复制/切换 version.json（CI 用）
│  └─ manifest.ts                  # build-manifest 读写
├─ public/                         # 仅前端静态资源（不含图标数据）
├─ src/
│  ├─ main.ts / App.vue / router.ts
│  ├─ pages/{HomePage, SetPage, LicensesPage, AboutPage}.vue
│  ├─ components/{SetCard, IconGrid, IconDetail, SearchBox, ColorPicker, LicenseBadge}.vue
│  ├─ data/{manifest.ts, sets.ts, search.ts, svg.ts}
│  ├─ workers/search.worker.ts     # 62.7 万枚规模的关键
│  └─ utils/{clipboard.ts, download.ts, zip.ts, license.ts}
├─ edgeone.json
├─ icons.config.ts                 # 白名单、分片阈值、数据基址等
└─ docs/icon-site-plan.md
```

### 5.2 COS 桶（数据）

```
cos://dyicons-data/                # 私有读 + CDN 回源鉴权
├─ version.json                    # 指针，覆盖式更新
├─ build-manifest.json             # 各套 hash（可选：仅 CI 用）
└─ v/
   └─ 2026.12.22-1/                # dataVersion 目录，发布后不再修改
      ├─ index.9f2c1a11.json
      ├─ mdi/
      │  ├─ meta.7b31d0aa.json
      │  ├─ names.2c9e01f3.txt
      │  ├─ 0-1299.4c8e11aa.json
      │  └─ 1300-2599.aa91f200.json
      └─ …
```

---

## 6. 发布架构：EdgeOne 前端 + COS/CDN 数据

### 6.1 两条线各管什么

| 线 | 内容 | 平台 | 发布频率 |
| --- | --- | --- | --- |
| 前端 | `dist`（HTML/JS/CSS，2–5 MB） | EdgeOne Pages | 改代码时 |
| 数据 | L1/L2/L3（约 780 MB / ~1,078 对象） | COS + CDN | 上游升级或自有图标变化时 |

**为什么能绕开限制**：

- EdgeOne Pages 的 **5 GiB 账户存储**和**"超过 10 条成功部署后旧部署失效"**只作用于 Pages 的部署产物。数据放到 COS 后，Pages 每个版本只有几 MB，部署记录不会被数据撑爆；
- 数据更新是 **COS 上传 + 覆盖 `version.json`**，**不产生新的 Pages 部署**，因此不受 10 条限制，回滚也不依赖 Pages 历史；
- COS 侧：**桶内对象数不限**（~1,078 个对象毫无压力）、单对象上限充裕（**简单上传 5 GB**，本方案最大 1.8 MB）、桶数量上限 200/账户；
- 数据体积与版本数由 COS 存储与生命周期管理，不再挤占 Pages 额度。

### 6.2 上传与版本切换

```bash
# 1) 生成本地产物（只重建变化套）
ICON_SETS=all npm run build:data -- --data-version=2026.12.22-1

# 2) 上传到新版本目录（增量：只传变化的套；未变套用服务端 Copy 复用到新目录）
npx coscli cp -r ./public-data cos://dyicons-data/v/2026.12.22-1/

# 3) 切换指针（先小流量验证：先用 ?v= 参数自测，再覆盖 version.json）
npx coscli cp ./version.json cos://dyicons-data/version.json
```

- 前端启动只读 `version.json`，其余路径全部来自它 → **切换版本 = 覆盖 1 个对象**。
- 可选灰度：`version.json` 内加 `canary: { ratio, dataVersion }`，前端按用户哈希决定走哪个版本（非必需）。

### 6.3 CDN 配置

| 项 | 配置 |
| --- | --- |
| 源站 | COS 桶（私有读，开启 CDN 回源鉴权）；绑定自定义加速域名（大陆需域名已备案） |
| 缓存（`/v/*`） | 365 天（CDN 缓存时间上限 365 天），命中 hashed/版本目录，永不失效 |
| 缓存（`/version.json`） | **不缓存**或 60 秒；发布后刷新 1 个 URL 即可（远低于每日 10,000 条刷新配额） |
| 压缩 | 开启智能压缩（默认对 `json/txt/js/css/html`、256 B–2 MB 生效）→ 分片 ≤1.8 MB 正是为此 |
| CORS | 桶 CORS 规则允许站点域名；同时在 CDN 响应头里加 `Access-Control-Allow-Origin: https://<站点域名>`、`Access-Control-Allow-Methods: GET` |
| 预热 | 可选：预热 L1 `index.<hash>.json`（每日 1,000 条配额，够用） |

### 6.4 回滚

1. 把 `version.json` 覆盖为上一个 `dataVersion` 的指针（旧版本目录仍在 COS，未删）；
2. CDN 刷新 `/version.json`；
3. 前端下次加载即回到旧数据；已缓存的 hashed 文件无需清理。

建议配合 COS 生命周期规则保留最近 N 个版本目录（如 30 天），避免无限增长。

---

## 7. 页面与路由

| 路由 | 页面 | 数据 |
| --- | --- | --- |
| `/` | 296 套卡片（虚拟滚动）+ 搜索框 | L1 |
| `/set/:prefix` | 图标网格 + 分类/变体筛选 | L2a + L2b（按需 L3） |
| `/set/:prefix?icon=<name>` | 同上 + 详情面板 | 该图标所在 L3 分片 |
| `/licenses` | 296 套的来源/作者/许可证汇总与筛选 | L1 |
| `/about` | 使用说明、数据来源、构建版本（`buildId`） | L1 |

- `createWebHistory` + EdgeOne SPA 回退（§12.2）。
- **不生成** `/{prefix}/{name}.svg`、`/{prefix}/{name}.html`，文件数不随图标数增长。
- 网格按 L2b 行号分批渲染（每 200 行一批），大套（如 `material-symbols` 数千枚）也不卡。

---

## 8. 单图标能力（全部客户端）

| 能力 | 实现要点 |
| --- | --- |
| 查看 | 用 L3 的 `body` + 根级宽高内联渲染；改色仅替换 `currentColor`；硬编码颜色的套标"不可改色" |
| 复制 SVG 源码 | `toSvg()` 结果 + license 注释，`navigator.clipboard.writeText` |
| 复制组件代码 | 当前框架片段（如 `<Icon name="mdi:home" />`） |
| 复制 id | `mdi:home` / `home.svg` |
| 下载单个 | `Blob(['image/svg+xml'])` + `<a download="{prefix}-{name}.svg">`（文件名仅 `[a-z0-9-]`） |
| 打包整套 | `client-zip` 流式打包（按分片顺序拉取，避免一次性全量入内存） |
| 打包筛选结果 | 同上，超过 3000 枚提示分批 |
| PNG（可选、默认不做） | canvas + `toBlob`，先把 `currentColor` 换成具体色 |

```ts
export function toSvg(icon: { body: string, width?: number, height?: number },
  d: { width: number, height: number },
  opts: { size?: string | number, color?: string, license?: string } = {}) {
  const w = icon.width ?? d.width, h = icon.height ?? d.height
  const body = opts.color ? icon.body.replaceAll('currentColor', opts.color) : icon.body
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${opts.size ?? '1em'}" height="${opts.size ?? '1em'}" viewBox="0 0 ${w} ${h}">`
    + (opts.license ? `<!-- ${opts.license} -->` : '') + body + '</svg>'
}
```

**无外部依赖**：不引入 `iconify-icon` 的远程加载器、不设任何 `API_ENTRY`；数据缺失时显示占位 + 控制台告警，**不发任何第三方请求**（列入验收）。

---

## 9. 搜索（62.7 万枚规模）

### 9.1 原则

- **不能**照搬 icones 的"单个大 meta 全量加载"；也**不能**把 62.7 万条名字塞进 L1。
- 索引按套分片（即 L2b `names.txt`），在 **Web Worker** 内建立，主线程只收结果。
- 首屏 0 开销；用户真正开始搜索时才加载。

### 9.2 分片与体积

| 项 | 估算 |
| --- | --- |
| 分片粒度 | 1 套 1 片（296 片）；平均 2,118 枚/套 |
| 单片体积 | 平均 42 KB 原文（gzip ~10 KB）；最大套（~6,600 枚）约 135 KB |
| 全量索引 | **约 12.5 MB 原文 / 约 3 MB gzip** |
| 首屏 | 0（仅 L1，150–220 KB gzip） |
| 首次"全库搜索" | 渐进加载 296 片，并发 4–6，拉完约 3 MB（gzip）；之后常驻内存 |

### 9.3 Worker 设计

```ts
// search.worker.ts（要点）
type Shard = { prefix: string, text: string, lines: string[] }
const shards = new Map<string, Shard>()

self.onmessage = ({ data }) => {
  if (data.type === 'load') {
    const lines = data.text.split('\n')     // 行号 = names.txt 行号 = 分片定位依据
    shards.set(data.prefix, { prefix: data.prefix, text: data.text, lines })
  }
  if (data.type === 'search') {
    const q = data.q.toLowerCase()
    const hits: Array<{ prefix: string, index: number, name: string }> = []
    for (const s of shards.values()) {
      let i = s.text.indexOf(q)             // 原文整段扫描，避免 62 万次数组遍历
      while (i !== -1 && hits.length < data.limit) {
        const start = s.text.lastIndexOf('\n', i) + 1
        const end = s.text.indexOf('\n', i)
        hits.push({ prefix: s.prefix, index: countLines(s.text, start), name: s.text.slice(start, end) })
        i = s.text.indexOf(q, end === -1 ? s.text.length : end)
      }
    }
    self.postMessage({ type: 'result', q, hits, loaded: shards.size })
  }
}
```

- 命中后用 `index` 查 `meta.chunks` 的 `[from, to]` 区间 → 直接定位到 L3 分片（无需再请求 names）。
- 移动端内存保护：同时驻留上限（如 60 套）+ LRU 淘汰；或提供"只搜当前套"模式（1 片，~10 KB gzip，几乎瞬时）。
- 匹配语法：子串优先；可选 `fzf` 在**已加载套**上做 fuzzy（`'exact`/`^prefix`/`suffix$`/`!exclude`），不额外常驻大索引。

### 9.4 加载顺序与反馈

1. 用户聚焦搜索框 → 立即返回"套名搜索结果"（L1 已在内存，296 套瞬时过滤）；
2. 同时按以下优先级加载 names 分片：① 已访问/收藏的套 → ② 用户当前筛选的分类 → ③ 其余按套体积升序（先出结果）；
3. 每加载完一片就重跑一次查询并增量追加结果，UI 显示"已索引 M/296 套"；
4. 全部加载完显示"全库已索引"，后续搜索 0 请求。

---

## 10. 许可证策略

### 10.1 数据与展示

- 每套许可证来自上游 `info.license`（`title` / `spdx` / `url`）与 `author`；自有套来自 `_set.json`。缺失 `spdx` 时按映射表归一化，仍无法判断记 `unknown`。
- **L1 带许可证字段**，因此：
  - 首页卡片显示 license 徽标（MIT / Apache-2.0 / CC-BY-4.0 / 自定义 / unknown）；
  - `/licenses` 页按许可证筛选、按套列出「来源（上游 Iconify 链接或自有）· 作者 · 许可证 · 是否限制性」；
  - 详情面板固定显示该套许可证与来源链接。
- 页脚与 `/about` 声明：图标版权归各套作者所有，使用前请遵守对应许可证。

### 10.2 导出与复制

| 场景 | 署名内容 |
| --- | --- |
| 复制/下载单个 SVG | `<!-- Icon from {set.name} by {author.name} - {license.title} ({license.url}) -->`，字段缺失则省略该段 |
| 打包 ZIP | 顶层 `LICENSE.txt`（站级说明 + 套清单）、`{prefix}/LICENSE.txt`（该套 title/url/作者） |
| 组件代码片段 | 注释里带 `set` 与 license title |

### 10.3 限制性许可证（**待确认，不自行下架**）

构建期按 `spdx`/`title` 打标 `restricted`（如 `CC-BY-NC-*`、`CC-BY-ND-*`、含 "non-commercial"/"no derivatives" 的自定义条款、以及 `unknown`）：

- 列表与详情显示醒目标记（如"仅限非商业"）；
- 复制/下载时弹一次确认提示，并在导出文件中写入条款链接；
- `/licenses` 提供"仅显示限制性套"的筛选，便于人工复核；
- **是否隐藏这些套、是否禁止下载，属于法务/产品决策 → 列为待拍板项**，方案默认**照常展示但强提示**。

---

## 11. 体积与文件数（全量）

| 项 | 全量数值 |
| --- | --- |
| 套数 / 图标数 | 296 / 626,980（上游 `@iconify/json@2.2.573`，解包 849,852,612 B ≈ 810 MiB） |
| 平均单枚 | 1.35 KB |
| L3 总量 | 约 760–800 MB（剥离元数据、剔除 hidden 后略小于上游） |
| 分片 | 483 片，**单片 ≤1.8 MB**（按 1300 枚阈值） |
| L2a | 296 × 2–8 KB ≈ 1.5 MB |
| L2b | 296 × 20–140 KB ≈ 12.5 MB（gzip ~3 MB） |
| L1 | 0.8–1.0 MB（gzip 150–220 KB） |
| 对象总数 | **约 1,078** |
| 单用户典型浏览成本 | 首页 ~200 KB(gzip) → 某套 ~15 KB(gzip) → 首个分片 ~500 KB(gzip) |

白名单示例（`ICON_SETS=mdi,tabler,logos`）：约 1.1 万枚、~15 MB、~15 个对象——用于先上线验证。

对照平台限制：

- EdgeOne Pages：**20,000 文件 / 25 MiB 单文件 / 5 GiB 账户存储** —— 前端只有几个文件、几 MB，全部满足；数据不再放这里。
- COS：**对象数不限**、单对象简单上传 **5 GB**、桶数 200/账户 —— 1,078 个对象、最大 1.8 MB，全部满足。

---

## 12. EdgeOne Pages 配置与限制

### 12.1 构建

```json
{
  "scripts": {
    "build:data": "tsx scripts/build-data.ts",
    "prebuild": "tsx scripts/build-data.ts --frontend-only",
    "build": "vite build",
    "dev": "tsx scripts/build-data.ts --local && vite"
  }
}
```

- **Node 版本 `24.11.0`**（EdgeOne 预装；满足 Vite 7 的 `^20.19 || >=22.12`）；保守可退 `22.21.1`。不要用 `22.11.0`/`20.18.0`。
- 前端构建**不生成数据**（数据由 `publish-cos` 线发布），因此 Pages 构建很快；`--local` 只给本地开发用（生成本地小样本数据）。
- 安装命令 `npm ci`；用 pnpm 时写成 `npm i -g pnpm@10 && pnpm install --frozen-lockfile`。

### 12.2 `edgeone.json`

```json
{
  "nodeVersion": "24.11.0",
  "installCommand": "npm ci",
  "buildCommand": "npm run build",
  "outputDirectory": "./dist",
  "rewrites": [{ "source": "/*", "destination": "/index.html" }],
  "headers": [
    { "source": "/assets/*", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] },
    { "source": "/index.html", "headers": [{ "key": "Cache-Control", "value": "no-cache" }] }
  ]
}
```

- SPA 回退：显式 `/* → /index.html`（平台也支持自动识别，但显式更稳，静态资源优先匹配）。
- 数据域名通过构建变量注入：`VITE_DATA_BASE=https://data.example.com`，前端拼 `${DATA_BASE}/version.json`。
- **字段支持差异**：Git 导入支持全部字段；"直接上传"方式仅支持 `redirects / rewrites / headers`。

### 12.3 限制清单

| 限制 | 数值 | 对本方案的影响 |
| --- | --- | --- |
| Pages 文件数 | 20,000/项目 | 前端仅几个文件 |
| Pages 单文件 | 25 MiB | JS/CSS 远小于此 |
| Pages 账户存储 | 5 GiB | 前端每次部署几 MB，可忽略 |
| 成功部署记录 | 超 10 条后旧部署失效（401） | 只影响前端回滚窗口；数据回滚走 COS 指针 |
| 构建机 | 免费 `standard` 4C/6GB | 前端构建很快；数据构建在本地/CI 做 |
| Node 版本 | 预装 14.21.3–24.11.0 | 选 24.11.0 |
| 项目域名/预览 | 项目域名固定，预览链接可能过期 | 长期站点绑自定义域名 |
| 备案 | 大陆加速区绑自定义域名需备案 | 不备案选全球区 |
| 函数 | Edge 5 MB/200 ms；Node 128 MB/30 s | 本方案不用函数 |
| COS 对象数 | 不限 | 1,078 个对象无压力 |
| COS 单对象 | 简单上传 5 GB | 最大 1.8 MB |
| COS 桶数 | 200/账户 | 1 个桶即可 |
| CDN 缓存时间 | 最长 365 天 | `/v/*` 设 365 天 |
| CDN 刷新配额 | URL 10,000/日、目录 100/日、预热 1,000/日 | 每次发布只刷 `version.json` 1 条 |
| CDN 压缩 | `json/txt` 等，256 B–2 MB | 分片 ≤1.8 MB 落在此区间 |

---

## 13. 增量更新与缓存失效

| 场景 | 动作 | 前端缓存结果 |
| --- | --- | --- |
| 上游某套升级 | 只有该套 `contentHash` 变 → 重建该套 L2a/L2b/L3；L1 重建（指针） | 未变套的文件名/内容不变 → CDN/浏览器缓存继续命中，**零重下** |
| 新增自有套 | 新建 `icons/<prefix>/` → 该套全量生成；L1 增加条目 | 其他套无影响 |
| 删除/隐藏套 | 从白名单/数据中移除；L1 去掉条目 | 旧 hashed 文件留在 COS，旧链接 404 由前端兜底 |
| 发布新版本 | 上传到 `v/<dataVersion>/` → 覆盖 `version.json` → 刷新该 1 个 URL | `version.json` 不缓存 → 下次加载即生效 |
| 回滚 | `version.json` 指回旧 `dataVersion` | 立即生效，无需前端部署 |

前端侧：

- 启动只认 `version.json`（`no-cache`）；`dataVersion` 变化 → 重置内存缓存与本地持久缓存（IndexedDB key 前缀带 `dataVersion`）；
- 每套数据以 hash 文件名请求 → 未变套无需重新下载；
- Service Worker 可选：仅缓存前端 shell（数据已由 CDN 长缓存覆盖），避免双重缓存带来的陈旧问题。

---

## 14. 待拍板项

### 14.1 「安装」按钮口径（**待确认**）

| 选项 | 内容 | 优点 | 代价 |
| --- | --- | --- | --- |
| **A. 发布 npm 包**（默认建议） | 额外产出 `@dyqn/icons`（`icons.json` + 组件/工具），「安装」展示 `npm i @dyqn/icons` 与 import 示例 | 最接近原站体验、可版本化、可被项目依赖 | 需 npm 账号/私有 registry 与发布流程；包与站点数据需同步发版 |
| B. 换成自建站用法片段 | 不发包，展示"复制 SVG / 复制组件 / 下载整套"说明与代码片段 | 零额外基础设施，立即可用 | 不是真正"安装"，用户需手动搬运 |
| C. 去掉按钮 | 详情面板只留复制/下载 | 最简单 | 与原站差异最大 |

**默认建议 A**；若近期不维护发布流程则退 **B**。**标注：待确认项**，未拍板前按 B 实现（可零成本切到 A）。

### 14.2 其他待确认

| 项 | 默认处理 |
| --- | --- |
| 限制性许可证套（NC/ND/自定义/unknown）是否隐藏或禁止下载 | **默认照常展示 + 强提示 + 导出带条款链接**，不下架 |
| 是否保留上游 `hidden` 套数据 | 默认生成但不展示（可配置为完全不生成） |
| 白名单默认值 | 默认 `all` |
| 是否需要 PNG 导出 | 默认不做 |
| 自有图标 prefix 前缀约定（如统一 `dy-`） | 待定；建议统一前缀便于区分来源 |

---

## 15. 风险与未解决事项

| 风险 | 影响 | 对策 |
| --- | --- | --- |
| 上游许可证混杂（尤其品牌类套） | 合规风险 | `/licenses` 汇总 + `restricted` 标记 + 导出署名；处置口径待拍板 |
| 数据量 810 MiB，首次全库搜索需拉 ~3 MB(gzip) | 弱网体验 | 渐进加载 + 优先热门/当前套 + "只搜当前套"模式 |
| 483 片 + 296 套文件，发布与校验复杂 | 运维成本 | 增量构建 + manifest 校验 + 发布脚本幂等 |
| COS + CDN 产生费用（存储/流量/回源） | 成本 | 分片压缩 + 长缓存命中；按流量预估监控 |
| 数据与前端版本不匹配 | 页面报错 | L1 内置 `schemaVersion`；前端与数据版本不兼容时提示刷新/降级 |
| 内联 SVG 的 XSS | 站点被注入 | 构建期清洗（script/`on*`/foreignObject/外链） |
| 大陆访问与备案 | 自定义域名不可用 | EdgeOne 全球区 + CDN 域名备案二选一 |
| 无服务器能力 | 无统计/收藏/上传 | 本需求不需要；将来需引入云函数（新方案） |

---

## 16. 实施顺序与验收

**顺序**：① 脚手架（Vite + Vue3 + TS + router）+ `icons.config.ts` → ② `build-data.ts` 打通上游单套（L1/L2a/L2b/L3 + hash + manifest）→ ③ 首页卡片（L1 内联样例，虚拟滚动）→ ④ 套页面（L2b 分批渲染 + L3 按需）→ ⑤ 详情面板（复制/下载/改色 + 许可证）→ ⑥ 搜索 Worker（按套懒加载 + 渐进）→ ⑦ `/licenses` → ⑧ `publish-cos.ts` + CDN 配置 + 版本切换 → ⑨ EdgeOne 前端部署 → ⑩ 增量更新与回滚演练。

**验收**：

- `dist` ≤ 5 MB、文件数 < 100；COS 对象数 ≈ 1,078、最大对象 < 2 MB；
- 首页首屏请求 ≤ 4 个（version、L1、assets），gzip 总量 < 300 KB；
- 任意套页面 `?icon=` 直接刷新不 404；62.7 万枚全库搜索可用且不卡主线程（Worker）；
- 全站 Network 无任何第三方图标请求（无 `api.iconify.design`）；
- 复制/下载 SVG 带正确署名；ZIP 含 `LICENSE.txt`；
- 覆盖 `version.json` 后新版本 1 分钟内全网生效；指回旧版本可回滚。

---

## 17. 参考（官方文档）

- EdgeOne Pages `edgeone.json`：`buildCommand`/`installCommand`/`outputDirectory`/`nodeVersion`/`buildMachine`/`redirects`/`rewrites`（SPA 回退）/`headers`
- EdgeOne Pages 直接上传：20,000 文件、25 MB 单文件；直接上传仅支持 `redirects/rewrites/headers`
- EdgeOne 排障指南：文件数/单文件/5 GiB 账户存储限制
- EdgeOne Pages 快速构建和部署：部署生命周期（超 10 条后旧部署失效返回 401）
- 腾讯云 COS 规格与限制：桶内对象数不限、单对象简单上传 5 GB、API/SDK 48.82 TB、桶数 200
- 腾讯云 COS CDN 加速配置：自定义加速域名需开启 CDN，国内接入需域名已备案
- 腾讯云 COS 跨域访问：CORS 规则配置（允许站点域名）
- 腾讯云 CDN 使用限制/刷新预热：缓存最长 365 天、URL 刷新 10,000/日、预热 1,000/日、智能压缩 256 B–2 MB
