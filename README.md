# 多元图标（DyIcons）

免费 SVG 图标资源站。中文为默认语言（路径无前缀），英文站统一走 `/en/` 前缀；纯静态、无服务端，图标以「套（set）→ 样式（style）→ 分类（category）」组织，支持浏览、套内筛选、全局搜索、复制代码与下载。

当前内容：**22 套 / 3923 个图标**（含 3 个多样式家族，共 8 个样式套）。这些数字来自 `icons/` 下的实际文件，随图标增减变化。

## 功能

- **首页**：三行无限滚动的图标墙、按家族合并的总量卡片、进入套库与用法页的入口。
- **套库 `/collections/`**：所有图标套的卡片列表，支持按套名或 prefix 做客户端筛选（不发请求）。
- **套 / 样式 / 分类页**：`/set/<prefix>/`、家族套 `/set/<family>/<style>/`、分类 `/set/<prefix>/<category>/`。
  - **Grid / List 双视图**：默认 `list`；List 尺寸区间 48–160px、Grid 32–96px，8px 步进，两种视图各自记忆尺寸（`localStorage`）。
  - **套内筛选**：按图标语义名（中文 / 英文）、原始文件名、别名实时过滤，并按分类分组展示。
  - **样式页签**：家族套可在样式间切换，切换时保留当前打开的详情卡（同名图标存在时）。
- **详情卡**：点任意图标打开，地址栏写入 `?icon=<name>` 便于分享同一页内的图标。
  - 复制 SVG（单行、带来源注释）、复制图标 ID（`prefix:name`）。
  - 代码页签 **React / Vue / CSS / SVG**（默认 React），每份代码可单独复制。
  - 下载 **SVG**，或按 viewBox 比例光栅化为 **512px PNG**（透明背景）。
  - `←` / `→` 在可见图标间切换，`Esc` 关闭。
- **全局搜索**：`Ctrl/Cmd + K` 打开，跨套搜索语义名与别名，最多返回 24 条，带图标预览。
- **深浅主题**：默认浅色，`index.html` 内联脚本在首屏前定主题（避免闪烁），切换后写 `localStorage` + cookie。
- **返回顶部**：滚动超过阈值后出现；详情卡打开时按钮自动抬高，避免遮挡。
- 导航、视图切换、代码页签、详情切换均支持键盘操作。

## 技术栈

- **Vue 3**（`<script setup>` + TypeScript）+ **vue-router 4**（HTML5 history，两级语言路由）
- **Vite 6** 构建；无 UI 组件库，样式为手写 CSS + CSS 变量（主题切换只换 `data-theme`）
- 构建期脚本用 **tsx** 直接跑 TypeScript（数据管线、预渲染、素材生成），不额外引入打包配置

## 目录结构

```
icons/                  图标源文件（唯一图标来源，入库）
  <套名>/               · 扁平套：直接放 *.svg
  <家族>/<样式>/        · 家族套：家族根目录放 _set.json，每个样式一套
    <分类>/             · 分类模式下，样式目录里再分分类目录
public/                 站点静态资源
  data/                 构建产物（忽略入库，由 icons/ 生成）
  favicon* og-*.png     站点图标与分享卡（入库，见「素材生成」）
scripts/                构建期脚本（见「scripts」）
src/                    前端源码
  pages/                HomePage / CollectionsPage / SetPage / UsagePage
  components/           App 内的全局搜索、图标详情卡
  data/                 数据加载（manifest）、搜索匹配（match）、SVG 生成（svg）、类型
  i18n/                 语言状态、路径规则、中英文案字典
  seo.ts                客户端 head 同步（title / canonical / hreflang / OG）
  style.css             全站样式与主题变量
docs/                   方案文档（站点定稿方案、Omnis 套组织方案）
index.html              入口 HTML（含主题防闪烁内联脚本）
```

## 本地开发与构建

```bash
npm install

npm run dev          # 先 build:data，再起 Vite 开发服务器（端口 3333，strictPort）
npm run build        # build:data -> vite build -> prerender
npm run preview      # 预览 dist 产物
```

单独执行：

```bash
npm run build:data   # 只重建 public/data（改图标后最常用）
npm run build:assets # 只重生成站点图标与分享卡（仅 Windows + 本机 Chrome/Edge）
```

`npm run build` 的固定顺序是：

1. `scripts/build-data.ts`：扫描 `icons/`，产出 `public/data/`；
2. `vite build`：打包前端，并把 `public/` 原样复制进 `dist/`；
3. `scripts/prerender.ts`：读 `dist/data`，为每个页面生成静态 HTML、`sitemap.xml`、`robots.txt`。

## 数据管线

```
icons/**/*.svg + _set.json + _labels.json
        │  scripts/build-data.ts
        ▼
public/data/version.json                    { buildId, index }
public/data/index.<hash>.json               L1 套级索引（套名、prefix、总数、样例、family/style）
public/data/<prefix>/meta.<hash>.json       L2 每套 meta（图标名、分类、分片表、标签）
public/data/<prefix>/<from>-<to>.<hash>.json L3 数据分片（图标 SVG body）
```

- 三层按需加载：`src/data/manifest.ts` 先取 `version.json` 拿到当前索引文件名，再取 L1；进入套页后才取 L2，再按 L2 的分片表取 L3。文件名里的 hash 是内容指纹，内容变了 URL 才变，可放心长缓存。
- 分片按 `CHUNK_MAX_ICONS = 1300` 与 `CHUNK_MAX_BYTES = 1.8MB` 切分。
- SVG 在构建期被解析：只保留图形本身与根节点上的表现属性（fill / stroke / viewBox 等），产出精简后的 body，客户端拼回完整 `<svg>`（`src/data/svg.ts` 的 `toSvg`）。
- 同一分类内重名图标会自动加 `-2` 后缀并在构建日志中提示。

### 四个 JSON 文件

| 文件 | 是否参与构建 | 作用 |
|---|---|---|
| `_set.json` | 是 | 套的元数据：`name`、`category`、`license`（`title` / `spdx` / `url`）、`author`（`name` / `url`）、`samples`、`styles`（样式目录 → `label` / `labelEn` / `name`，样式顺序按目录名排序）、`categoryLabels`（分类展示名，可只写中文或 `{ zh, en }`）、`layout: "categories"`（声明分类模式）。家族套里放在家族根目录，子样式目录可覆盖。缺失时构建告警，用目录名兜底、`license` 记为 `unknown`。 |
| `_labels.json` | 是 | 图标语义标签：`{ "icons": { "<图标名>": { "zh", "en", "aliases": [], "original" } } }`（`icons` 是必需字段，缺失会告警并跳过）。`original` 记录改名前文件名，改名后或回滚后仍能匹配同一份标签；`aliases` 参与搜索。 |
| `_palette.json` | 否 | 只记录某套的彩色化映射（色板、分配规则、逐图标颜色），**构建不读取**；颜色已经写进 SVG 本身，文件用于说明与复现。目前仅 `Colorful Doodle Elements` 有。 |
| `_rename.json` | 否 | `rename-icons.ts --apply` 生成的 `{ "map": { 旧名: 新名 } }`，**构建不读取**，用于 `--rollback` 回滚改名。不可由其他数据重建。 |

## scripts

| 脚本 | 用途 |
|---|---|
| `build-data.ts` | 数据管线：`icons/` → `public/data` 三层索引与分片。只读源文件，不修改 `icons/`。 |
| `prerender.ts` | 构建期预渲染：为各语言下的首页、套库、用法、每个套 / 样式 / 分类生成静态 HTML（含 title、description、canonical、hreflang、OG / Twitter、JSON-LD 与可见静态内容），并生成 `sitemap.xml`、`robots.txt`。 |
| `gen-assets.ts` | 生成站点图标（favicon、apple-touch-icon、android-chrome）与中英分享卡（1200×630 `og-zh.png` / `og-en.png`）。用本机 Chrome / Edge 无头截图光栅化，路径里硬编码的是 Windows 安装位置，**只在 Windows 且装了 Chrome/Edge 时可用**；产物入库，不参与每次构建。 |
| `gen-labels.ts` | 依据英文文件名 + `icon-terms.json` 词表生成 `_labels.json` 初稿（`--write` 落盘），并规范文件名。无法分解的残片会打印，需补词表。 |
| `rename-icons.ts` | 按 `_labels.json` 把 SVG 改成语义文件名（`--apply`），生成 `_rename.json`；`--rollback` 反向还原。会同步 `_set.json` 的 `samples`。 |
| `contact-sheet.ts` | 把一套 SVG 拼成带序号的雪碧图（HTML + PNG），便于视觉识别与人工校对，默认输出到 `.tmp/vision`。只读 `icons/`。 |
| `verify-search.ts` | 直接读 `public/data` 的 L1 + L2，用与浏览器同一份 `match.ts` 跑查询，校验搜索命中（可指定查询与语言）。只读产物。 |
| `icon-terms.json` | `gen-labels.ts` 的中英词表（`terms` / `redirects`），不是图标数据。 |

## 新增一套图标

**扁平套**（目录下直接是 SVG）：

```
icons/My Set/
  shape001.svg
  shape002.svg
  _set.json        # name / license / samples
  _labels.json     # 可选，语义名 + 中英标签
```

**家族套**（一套多样式，每样式一个前缀 `<family>-<style>`）：

```
icons/My Family/
  _set.json                 # family + styles{ line: { label, labelEn, order } }
  line/  <图标>.svg  _labels.json
  solid/ <图标>.svg  _labels.json
```

**分类模式**（`_set.json` 里 `layout: "categories"`，子目录是分类而不是样式）：

```
icons/My Family/categories/     # 每个子目录是一个分类
```

步骤：

1. 把 SVG 放进对应目录（文件名建议语义化，如 `arrow-down.svg`）；
2. 写 `_set.json`：至少 `name` 与 `license`；
3. 需要中文名 / 搜索别名时补 `_labels.json`（可用 `gen-labels.ts` 生成初稿）；
4. `npm run dev`（会先跑 `build:data`）或 `npm run build:data` 验证；
5. 新页面与 sitemap 由 `npm run build` 自动产出，无需手改路由。

已知现状：`Geometrica`、`UX Flows/Blueprint mode`、`UX Flows/Dark mode` 目前没有 `_set.json`，构建会告警并用目录名兜底。

## 多语言（i18n）

- 语言由**路由**决定：中文无前缀，英文统一 `/en` 前缀（`src/i18n/paths.ts`）。`routes` 为每种语言各生成一份（`meta.locale`）。
- 文案集中在 `src/i18n/messages.ts`，`t(key, params)` 按当前语言取值；预渲染脚本与前端共用同一份字典，避免静态 HTML 与浏览器文案漂移。
- 手动切换语言后写入 `localStorage`（`dyicons-lang`）与 cookie（`dyicons_lang`）；下次从 `/` 进入时按记忆语言跳转，直接访问不带前缀的深层地址仍按中文处理。
- `<html lang>` 跟随语言更新。

## SEO 与预渲染

- `scripts/prerender.ts` 生成**每语言每页面一份静态 HTML**（当前共 156 页：中文 78 / 英文 78），内含 title、description、canonical、`zh-CN` / `en` / `x-default` 三组 hreflang、OG + Twitter 标签、JSON-LD，以及供爬虫直接读取的可见静态内容；浏览器打开后由 Vue 接管 `#app`。
- 同时生成 `sitemap.xml`、`robots.txt`。
- 站点域名默认写死 `https://icons.dyqn.com`（canonical / sitemap / og:url / JSON-LD 都用它）；需要指向别的域名时用环境变量 `SITE_ORIGIN` 覆盖。
- 客户端跳转由 `src/seo.ts` 同步同一批 head 标签，保证地址、语言与 head 一致。
- 预渲染产物是目录 + `index.html`，因此站内地址统一以 `/` 结尾（路由里做了尾斜杠归一），这样静态托管才能直接命中文件。

## 部署（EdgeOne Pages）

| 配置项 | 值 |
|---|---|
| 安装命令 | `npm ci` |
| 构建命令 | `npm run build` |
| 输出目录 | `dist` |
| Node 版本 | 22（见 `.nvmrc`） |
| 环境变量 | 不需要；仅在部署到非 `icons.dyqn.com` 的域名时才设 `SITE_ORIGIN` |

`npm run build` 不调用 `gen-assets.ts`，所以 EdgeOne 构建机不需要浏览器；站点图标与分享卡直接用仓库里的产物。

## 许可

- 仓库目前**没有 `LICENSE` 文件**，代码与图标的使用条款尚未正式声明。
- 各图标套的许可记在其 `_set.json` 的 `license` 字段里，**当前全部为 `unknown`**。站点会在详情卡展示该值；复制出的 SVG 只在许可不是 `unknown` 时才附加许可说明注释。
- 需要正式对外发布时，请先补各套的真实许可信息（`license.title`，必要时加 `spdx` / `url`），再补仓库级 `LICENSE`。
