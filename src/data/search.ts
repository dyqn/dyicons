import type { SetMeta } from './types'
import type { SearchHit } from './match'
import { loadChunk, loadIndex, loadMeta } from './manifest'

export interface SearchIndex {
  metas: Map<string, SetMeta>
  hits: SearchHit[]
}

let indexPromise: Promise<SearchIndex> | null = null

/** 按需加载：各套 meta 里已有图标名清单与语义标签，不必拉分片就能搜索 */
export function loadSearchIndex(): Promise<SearchIndex> {
  indexPromise ??= (async () => {
    const index = await loadIndex()
    const metas = await Promise.all(index.sets.map(set => loadMeta(set.meta)))
    const hits: SearchHit[] = []
    for (const meta of metas) {
      for (const name of meta.names) {
        hits.push({
          name,
          prefix: meta.prefix,
          setName: meta.name,
          label: meta.labels?.[name],
          family: meta.family,
          familyName: meta.familyName,
          styleSlug: meta.style?.slug,
          styleLabel: meta.style?.label,
          styleLabelEn: meta.style?.labelEn,
        })
      }
    }
    return { metas: new Map(metas.map(m => [m.prefix, m])), hits }
  })()
  return indexPromise
}

export interface PreviewIcon {
  body: string
  width: number
  height: number
}

const bodies = new Map<string, Map<string, PreviewIcon>>()

/** 结果里的图标需要渲染 SVG body，此时才按套拉分片 */
export async function loadSetBodies(meta: SetMeta): Promise<Map<string, PreviewIcon>> {
  const cached = bodies.get(meta.prefix)
  if (cached && cached.size >= meta.total)
    return cached

  const map = cached ?? new Map<string, PreviewIcon>()
  bodies.set(meta.prefix, map)
  for (const chunk of meta.chunks) {
    const file = await loadChunk(chunk.file)
    for (const [name, entry] of Object.entries(file.icons))
      map.set(name, { body: entry.body, width: entry.width ?? file.width, height: entry.height ?? file.height })
  }
  return map
}
