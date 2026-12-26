# Omnis 图标套：三种组织方案对比与落地建议

> 本文档只做方案分析，**未修改 `src/`、`scripts/`、`icons/` 下任何文件，也未执行构建**。
> 需求前提：`Omnis` 结构为 **3 种样式 × 每种样式 8 个分类**；每个分类的图标数量当前未定。

---

## 0. 现状基线（方案必须贴着这些事实设计）

### 0.1 当前数据结构

| 层 | 文件 | 内容 | 位置 |
| --- | --- | --- | --- |
| L1 | `data/index.<hash>.json` | `{ schemaVersion, buildId, sets: SetSummary[] }`，每套含 `samples` 8 枚内联 body | `src/data/types.ts:21-38` |
| L2 | `data/<prefix>/meta.<hash>.json` | `prefix/name/total/category/license/author/width/height/names[]/chunks[]` | `src/data/types.ts:47-58` |
| L3 | `data/<prefix>/<from>-<to>.<hash>.json` | `{ prefix, width, height, icons: Record<name, {body, width?, height?, left?, top?}> }` | `src/data/types.ts:60-65` |

### 0.2 构建管线事实（决定可选空间）

- **一个目录 = 一个套 = 一个 prefix**：`readSetInfo()` 用目录名 `toPrefix()` 生成 prefix（小写、非字母数字转 `-`），`prefix` 冲突会直接构建失败（`scripts/build-data.ts:54-60, 227-239`）。
- **只读目录顶层文件**：`readdir(dir)` 后只取 `.svg`，**不支持子目录**（`scripts/build-data.ts:241-247`）。所以「样式/分类做成子目录」在当前管线里会被静默忽略（不会报错，只是少图标）。
- `_set.json` 现有键：`name/category/license/author/samples`（`scripts/build-data.ts:168-188`，`icons/various Logo shapes/_set.json` 为实例）。
- **分片规则**：每套独立分片，`CHUNK_MAX_ICONS = 1300`、`CHUNK_MAX_BYTES = 1.8 MB`，两者先到先切（`scripts/build-data.ts:22-23, 190-207`）。
- **L1 样例固定 8 枚**（`SAMPLE_COUNT = 8`），来自 `_set.json.samples` 或排名字典序前 8 个。
- **图标条目没有分类字段**，`SetMeta.category` 是**整套级**的单一字符串。
- **没有别名/变体支持**：管线只输出 `body`，不处理 Iconify 的 `aliases`/`suffix`/`prefixes`。
- 分片文件名带内容 hash，`version.json` 带 `buildId`，整套数据每次重建都会重算 hash（`scripts/build-data.ts:298, 362-372`）。

### 0.3 运行时事实

- 路由只有两条：`/`、`/set/:prefix`；套内选中图标走 query `?icon=<name>`（`src/router.ts`、`src/pages/SetPage.vue`）。
- 套内交互现状：名称搜索（`filteredNames`）、**Grid/List 视图**、**尺寸滑杆**；视图与尺寸写 `localStorage`（`dyicons_view_mode`、`dyicons_tile_size_list`、`dyicons_tile_size_grid`）。
- 全局搜索：`loadSearchIndex()` 会**并行拉取所有套的 L2 meta**，把 `names[]` 摊平成内存 hits（`src/data/search.ts:17-30`）；只有需要预览时才按套拉 L3（`loadSearchIndex` + `loadSetBodies`）。
- 首页：L1 每套一张卡片，预览用内联 `samples`（8 枚），无额外请求。

### 0.4 当前体量参照（用于估算）

| 套 | 图标数 | L3 总体积 | 单枚均值 |
| --- | --- | --- | --- |
| geometrica | 150 | 53,266 B | ~355 B |
| various-logo-shapes | 70 | 102,771 B | ~1,468 B |

即单枚 body 的合理区间是 **0.35–1.5 KB**，取决于图形复杂度。

---

## 1. 三种组织方式

三种方案都必须解决两个**当前不存在**的维度：

- **样式（style）**：outline / solid / duotone 等，3 个；
- **分类（category）**：每样式 8 个，用于分组浏览与筛选。

区别在于这两个维度放在哪一层表达。

### 方案 A：一套三样式（IconifyJSON `prefixes` / `suffixes` 变体）

**映射思路**：一个 `omnis` prefix 承载 3 个样式；样式用 Iconify 的「多前缀包」或「别名后缀（suffix）」表达，分类放进 `info.categories`。

**必须先说清的现实**：

1. Iconify 的 `suffix` 属于**别名**机制（alias 指向 `parent` 再做变换/命名后缀），语义是"同一形状的命名变体"，而 3 种样式通常是**三份不同的路径数据**，无法用 alias 复用，只能各自存 body。
2. 本项目**不加载 Iconify loader**，L1/L2/L3 都是自建 schema，`prefixes`/`info.categories` 目前**没有任何读取代码**。要用它，等于给数据层加一层"套内子前缀 + 分类表"的新结构。
3. 现有约束"一个 prefix = 一套 = 一个目录 = 一份 meta"（见 0.2）会被打破：`omnis` 的 meta 需要变成 `{ styles: { outline: {...}, solid: {...} } }` 之类的嵌套结构，或引入"套内 style 分区"概念。

> 备注：Iconify 规范里 `info.categories`（分类 → 图标名数组）确实是标准字段；但 `prefixes`/`suffix` 的具体语义建议在实施前对照官方 `IconifyJSON` 类型定义再确认一次，本方案不臆测其能力边界。

| 维度 | 表现 |
| --- | --- |
| 数据结构 | L1：1 条（`omnis`）；L2：1 份 meta，内含 3 个样式分区 + 1 张分类表；L3：所有样式共用一套分片序列 |
| URL/路由 | `/set/omnis?style=outline&category=arrows`；或 `/set/omnis/outline`（需新增嵌套路由） |
| 页面呈现 | 一个页面内切换样式最自然（无需跳路由，若数据一次拉全） |
| 搜索 | hit 需要 `{name, prefix:'omnis', style, category}`；同名 3 变体天然聚在一条 prefix 下，但 hits 数量 ×3 |
| 分片体积 | 3 样式共用 1300 枚/1.8 MB 的预算：7200 枚 → 约 6 片，**样式边界不保证对齐分片**；只进一个样式也要吃跨样式分片 |
| 增量更新 | 改一个样式中的一个分类 → L2 的 `names`/分类表变更 → meta hash 变；L3 只变受影响分片；L1 hash 变（samples 可能不变，但 index 整体重写） |
| 实现改动面 | **最大**：schema（L1/L2 增嵌套）、构建脚本（按样式分区 + 分类表 + 分片对齐）、`manifest.ts`/`types.ts`、SetPage（样式切换 + 分类）、搜索（hit 增加字段） |
| 主要风险 | 与"一套一 prefix"的所有现有约定冲突；分片跨样式；上游 Iconify 兼容性只是名义上的，实际是本项目自定义扩展 |

### 方案 B：拆 3 套（每个样式一套）

**映射思路**：`omnis-outline` / `omnis-solid` / `omnis-duotone` 三个目录 → 三个 prefix → 三套独立 L2/L3。分类通过 `_set.json` 的 `categories` 表（分类名 → 图标名数组）透传到 meta/L2。

| 维度 | 表现 |
| --- | --- |
| 数据结构 | L1：3 条 `SetSummary`（各带 8 枚 samples）；L2：3 份独立 meta，各含 `names[]` +（新增）`categories`；L3：每套独立分片，互不影响 |
| URL/路由 | `/set/omnis-outline?category=arrows`；样式切换 = 跳到 `/set/omnis-solid?icon=<同名>`（现有 `/set/:prefix` 路由**不需要改**） |
| 页面呈现 | 每套页面内部：顶部样式切换（3 个 chip，跳兄弟套）+ 分类 chip + 现有 Grid/List/尺寸；首页出现 3 张卡（或用 `family` 字段合并成 1 张卡 + 3 个样式入口） |
| 搜索 | hits 中同名 3 条（`arrow-left` 出现 3 次，分属不同 setName）；结果里用 setName/样式徽标区分；需要可选"按基名聚合"策略 |
| 分片体积 | 每样式独立按 1300 枚/1.8 MB 切；N=300/分类 → 2,400 枚/样式 → 每样式 2 片，共 6 片；单样式浏览只需本套分片 |
| 增量更新 | 加分类/改一个样式 → **只影响该样式的 meta 与该分片**；另两套的 L3 文件 hash 不变；L1 整体重建（3 条中 1 条变化） |
| 实现改动面 | **最小**：构建脚本只需把 `_set.json` 的 `categories`（及可选 `family`/`style`）透传进 L2/L1；SetPage 加分类 chip + 样式切换（跳路由）；搜索可选加聚合 |
| 主要风险 | 首页套数膨胀（3 张卡）；搜索同名重复；"一套图标被拆成 3 套"在产品语义上要先接受 |

### 方案 C：一套平铺，样式与分类编码进图标名/元数据

**映射思路**：`icons/omnis/` 一个目录，文件名承载维度，例如 `outline-arrow-left.svg`、`solid-arrow-left.svg`；分类可选编码进名字（`outline-arrows-arrow-left`）或在 `_set.json` 维护分类表。零 schema 改动即可上线（分类若只靠名字，则筛选=名字前缀匹配）。

| 维度 | 表现 |
| --- | --- |
| 数据结构 | L1：1 条；L2：1 份 meta（`names[]` 含样式前缀，可选 `categories` 表）；L3：单套分片（7,200 枚 → 约 6 片） |
| URL/路由 | `/set/omnis?style=outline&category=arrows&icon=outline-arrow-left`；样式/分类从名字解析或查分类表 |
| 页面呈现 | 单页切换样式最省事（同一份 names 过滤即可，无需跳路由）；但名字里带样式前缀，展示时需剥离 |
| 搜索 | 命中名含样式词（搜 "outline" 会命中全部），需要剥离前缀后再匹配，否则噪声大；hits 数量 ×3 |
| 分片体积 | 与 A 相同：单套预算内切分；但**字典序排序天然把同样式排在一起**（`outline-*` / `solid-*`），片边界大概率与样式大致对齐（不保证） |
| 增量更新 | 加样式/加分类 = 只加文件；零 schema 改动；但 L2 的 `names` 很大（7,200 枚 ≈ 110–180 KB），全局搜索首次会拉这份大 meta |
| 实现改动面 | **小**：不用改构建脚本（仅可选加分类表）；SetPage 需解析名字 + 加样式/分类 UI；搜索需剥离前缀 |
| 主要风险 | 命名成为唯一事实来源（改样式=改文件名=改 URL/外链）；展示名剥离逻辑散落前端；复制/下载的文件名会带样式前缀（或需再映射） |

### 1.4 横向对照表

| 维度 | A 一套多变体 | B 拆三套 | C 一套平铺 |
| --- | --- | --- | --- |
| 改动构建脚本 | 大（分区+分类表+分片对齐） | 小（透传分类表） | 无（或仅分类表） |
| 改动数据 schema | 大（L1/L2 嵌套） | 小（L2 加可选字段） | 无 |
| 路由改动 | 需嵌套路由或 query | 仅 query | 仅 query |
| 首屏按样式取数 | 差（可能拉跨样式分片） | 好（各套独立，1–2 片） | 中（片边界大致对齐） |
| 单样式增量发布 | 差（meta 共享，需整体重算） | 好（互不影响） | 中（共享 meta，一份变全变） |
| 首页卡片数 | 1 | 3 | 1 |
| 搜索同名去重难度 | 中（同 prefix 内 3 条） | 中（3 套各 1 条） | 高（名字带前缀，匹配与展示都要剥） |
| 未来并入 Iconify 全量 | 概念上最像上游，但需自建 schema | 天然就是上游风格（每样式一 prefix） | 与上游风格不一致 |
| 回滚单个样式 | 难 | 容易（删/改一个目录） | 难（同名文件混在一起） |

---

## 2. 规模不确定时方案怎么变

设每分类图标数为 `N`，总枚数 = `3 样式 × 8 分类 × N = 24N`；单枚 L3 体积按 0.35–1.5 KB 估算。

| N（每分类） | 总枚数 | L3 总体积 | 按 1300 枚/片 | 按 1.8 MB/片 | 片数（先到先切） | L2 `names` 体量（约） |
| --- | --- | --- | --- | --- | --- | --- |
| 30 | 720 | 0.25–1.1 MB | 1 | 1 | **1** | 11–18 KB |
| 100 | 2,400 | 0.85–3.6 MB | 2 | 2 | **2** | 36–60 KB |
| 300 | 7,200 | 2.5–10.8 MB | 6 | 2–6 | **6** | 110–180 KB |
| 1,000 | 24,000 | 8.4–36 MB | 19 | 5–20 | **19 左右** | 360–600 KB |

（`names` 按每名 15–25 B 估；当前 geometrica meta 1,851 B / 150 名 ≈ 12 B/名，长名会更高。）

### 2.1 三个分片粒度选项

| 粒度 | 请求数（进 1 个分类） | 首屏浪费 | 缓存/更新 | 适用规模 |
| --- | --- | --- | --- | --- |
| 整样式一片（1300 枚上限） | 1–2 | 高（想看 100 枚可能拉 1300 枚） | 改 1 枚图标 → 整片 hash 变 | N ≤ ~100 |
| 按样式分片（现状规则照旧） | 1–2/样式 | 中 | 同上 | N ≈ 100–300 |
| 按分类分片（8 片/样式） | 1 | 低（拉多少显示多少） | 改一个分类只动一片 | N ≥ 150，或单分类 > 300 枚 |

### 2.2 阈值建议

- **保留** `CHUNK_MAX_BYTES = 1.8 MB`（与部署侧缓存粒度、单文件预压缩成本匹配）。
- **下调** `CHUNK_MAX_ICONS`：当存在分类维度时，建议 1300 → **600–800**，让"一个分类"通常落在 1 片内。
- **触发按分类分片的条件**：`单分类枚数 ≥ 150` 或 `单样式总枚数 > 2 片`。实现上就是让分片边界跟随分类分组（`names` 排序改为「分类序 → 名字典序」，分片只允许在分类边界切开）。
- **L2 上限观察点**：单套 `names` 超过 ~200 KB 时，全局搜索的首屏成本开始显性（现在 `loadSearchIndex` 会拉所有 meta），此时要么把 meta 拆成"名字索引 + 分类表"两个文件，要么按分类分 meta。

---

## 3. 前端需要新增的维度

### 3.1 新增三件事

1. **套内按分类分组浏览**：分组标题 + 分类 chip（"全部" + 8 个分类）。当前 `.grid` 是纯 `v-for` 平铺，需要插入分组标题行（Grid 视图下标题要跨整行，`grid-column: 1 / -1`）。
2. **样式切换器**：3 段式控件，形态可复用现有 `.view-toggle`（radiogroup），但语义不同——见 3.2。
3. **筛选状态进 URL**：`?category=arrows`、`?style=outline`，与既有 `?icon=` 共存；刷新/分享/浏览器后退都能还原。无效值（分类不存在）应回落到"全部"而不是空列表。

### 3.2 三种"切换器"的语义必须分清

| 控件 | 维度 | 存哪里 | 切换代价 | 现状 |
| --- | --- | --- | --- | --- |
| Grid / List | 纯视图 | localStorage（`dyicons_view_mode`） | 0 请求 | 已实现 |
| 尺寸滑杆 | 纯视图 | localStorage（两套 key） | 0 请求 | 已实现 |
| 分类 chip | 数据筛选 | URL（`?category=`） | 0 请求（names 已在内） | 新增 |
| 样式切换 | **数据维度** | URL（`?style=`）或路由 | 若同页换样式需要另 2 套的 meta+分片（B 方案=跳路由重新拉） | 新增 |

建议：分类用 chip 就地筛选（不请求）；样式用"跳兄弟套路由"（方案 B），因为跨样式数据本就不同。

### 3.3 与 icones 的差异

| 维度 | icones 的做法 | 本项目现状/建议 |
| --- | --- | --- |
| 组织单位 | 一个 prefix = 一个样式（如 `mdi` 与 `mdi-light` 是两个独立套），**没有"样式切换器"概念** | 方案 B 最接近这一心智；方案 A/C 会引入 icones 没有的"套内样式"层 |
| 分类 | 套内分类 chip（来自 `info.categories`），"All" + 若干分类 | 当前完全没有分类 UI，需要新增；数据侧需 `categories` 表 |
| 页面结构 | 左侧套列表（collection 导航）+ 右侧网格 + 详情；筛选走 URL | 本项目是 `/` 首页卡片 + `/set/:prefix` 单页，无左侧导航；筛选进 URL 可对齐 |
| 单图标 | 详情面板 + 复制/下载 | 已具备（`IconDetail`） |
| 样式表达 | 独立套，靠命名/卡片呈现 | B：同 icones；A/C：需自造概念 |

---

## 4. 命名与落盘建议

### 4.1 目录（推荐方案 B）

```
icons/
  Omnis-Outline/
    _set.json
    arrow-left.svg
    arrow-right.svg
    ...
  Omnis-Solid/
    _set.json
    ...
  Omnis-Duotone/
    _set.json
    ...
```

- prefix 由目录名 slug 化：`Omnis-Outline` → `omnis-outline`（`toPrefix()` 规则）。
- **样式只体现在目录/prefix，不出现在图标名里**：`omnis-outline` 套内就是 `arrow-left`，复制/下载得到 `arrow-left.svg` 不会重复样式词。
- **分类不落到文件名**，只作为元数据（增删分类无需重命名文件；也不会出现 `arrows-arrow-left` 这种双重语义）。

### 4.2 `_set.json` 扩展（新增可选键，向后兼容）

```json
{
  "name": "Omnis Outline",
  "family": "Omnis",
  "style": "outline",
  "category": "Omnis",
  "license": { "title": "unknown" },
  "author": { "name": "…" },
  "categories": {
    "Arrows": ["arrow-left", "arrow-right"],
    "Files": ["file-add", "file-remove"]
  },
  "samples": ["arrow-left", "file-add"]
}
```

- `family`/`style`：供首页合并展示与样式切换器跳转（方案 B 需要）。
- `categories`：分类名 → 图标名数组；构建期可校验"每个图标最多属于 1 个分类 / 是否存在重复或缺失"。
- 现有 `category`（单字符串）保留原义，避免影响现有两套。

### 4.3 prefix 冲突控制

- 规则：全小写、`a-z0-9-`（`toPrefix` 已保证），建议追加"**保留命名空间**"清单。
- 上游风险：`omnis` 是通用词，将来若并入 Iconify 全量，存在与上游同名 prefix 的可能。现有校验只在**本次构建内**查重（`prefixSeen`），跨来源需要额外一份保留名单（例如 `dy-omnis-*` 或 `omnis-*` 白名单化）。
- 备选：直接把 prefix 定成 `omnis-outline` / `omnis-solid` / `omnis-duotone`，并规定"自有套统一 `omnis-` 前缀族"，并入上游时用前缀族整体避让。

---

## 5. 迁移与增量成本

| 动作 | A 一套多变体 | B 拆三套 | C 一套平铺 |
| --- | --- | --- | --- |
| 加 1 个分类（8→9） | 改 L2 分类表 + 3 个样式的分区；meta hash 变；分片可能重排 | 改该样式 `_set.json` 的 `categories` + 加文件；只动该套 meta/分片 | 加文件（+分类表）；单套 meta 变，全部样式共享 |
| 加 1 个样式（3→4） | 改 schema 分区 + 分类表 + 分片对齐；首页/搜索都要适配 | 新目录 + `_set.json` + 首页多一张卡（或 family 合并自动带出）；其余两套零改动 | 加一批文件；L2 `names` 变大；样式切换器需把新值列入 |
| 重命名图标 | 改文件名 + 所有分类表/别名引用 | 改文件名 + 该套分类表引用 | 改文件名（名字即维度，风险最高） |
| 删除一个分类 | 改分类表；分片重排 | 删文件 + 改分类表；只影响该套 | 删文件；分类表/解析逻辑同步 |
| 回滚某个样式到上一版 | 需整包回滚 | 单独替换该 prefix 的分片与 meta | 需反向删/改文件 |
| 对 L1 的影响 | 每次重建 index hash 都变（1 条记录） | 每次重建 index hash 都变（3 条中 1 条内容变） | 同 A（1 条记录） |
| 对全局搜索的影响 | hits ×3，同 prefix 内需聚合 | hits ×3，跨 setName 需聚合 | hits ×3 且名字带样式词，匹配需剥离 |

**总体结论**：增量频率最高的是"加分类/加图标"，B 的爆炸半径最小（只重建一个 prefix）；A 每次都要动共享 meta；C 没有 schema 成本但把维度压进了文件名，长期改名的代价最高。

---

## 6. 推荐方案

**推荐 B（3 个 prefix）+ `_set.json` 增加 `family` / `style` / `categories` + 前端"分类 chip + 样式切换（跳兄弟套）"。**

理由：

1. **零改动现有三层索引**：一套一 prefix、一套一分片序列、`names` 摊平搜索，全部照旧；新增只有两个可选字段，向后兼容现有 2 套。
2. **样式是最稳定的维度**：3 个样式几乎不会再变；把"稳定维度"放在 prefix（数据边界）上，把"变动维度"（分类、图标）放在套内，增量爆炸半径最小。
3. **首屏友好**：进 `omnis-outline` 只拉该套 1–2 片；方案 A/C 的共享分片会带出另外两个样式的字节。
4. **与 Iconify 上游心智一致**：`mdi` / `mdi-light` 就是分开的 prefix，将来并入全量不会出现"套内多前缀"这种非标准结构。
5. **可渐进**：先只做数据（3 套自动出现在首页/搜索），再补分类 chip 与样式切换器，每一步都能独立验证。

代价（需要你接受）：首页会多 2 张卡（可用 `family` 合并显示，但那是产品选择）；搜索同名 3 条需要去重/聚合策略；样式切换是路由跳转（会重新拉目标套数据，但只有 1–2 片）。

如果**首页必须只有一张卡**且**不希望样式切换跳路由**，那 A/C 更贴近诉求，但要接受 schema 改动（A）或"名字即维度"（C）的长期成本。

---

## 7. 需要你拍板的点（不替你决定）

1. **首页呈现**：3 张独立卡片 / 1 张 family 卡片 + 3 个样式入口（后者需要 `family` 合并逻辑）。
2. **样式切换方式**：跳路由（B 自然形态，重新取数）还是同页原地切换（需要一次加载 3 套 meta+分片）。
3. **分类交互形态**：chip 筛选（只显示一组）/ 分组平铺（全部显示 + 标题分组）/ 折叠手风琴。
4. **筛选是否进 URL**（我建议进，便于分享与刷新还原）；若同时保留 `?icon=`，需定优先级（建议 icon > category > style）。
5. **图标名是否带样式前后缀**（影响复制/下载得到的文件名、搜索噪声）。
6. **同一图标跨样式是否要聚合**：全局搜索里 `arrow-left` 出现 3 次，是"3 条结果"还是"1 条 + 3 个样式变体"。
7. **许可证与作者**：3 个 `_set.json` 必须给出；缺失就按 `unknown` 上线（与现有 Geometrica 一致），不编造。
8. **每分类实际规模 N**：决定分片是"整样式"还是"按分类"（阈值见 2.2），也决定 L2 `names` 是否需要拆分。
9. **`_set.json` 是否接受新增键**（`family`/`style`/`categories`）：这是唯一需要动 `scripts/build-data.ts` 的地方，若不允许改脚本，则分类只能靠命名编码（退回方案 C 的形态）。
