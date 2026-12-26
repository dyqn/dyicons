import type { ChunkFile, IndexFile, SetMeta } from './types'

/** public/data 下的数据根路径（dev 与 build 都走 Vite 的静态托管） */
const DATA_BASE = `${import.meta.env.BASE_URL}data/`

const jsonCache = new Map<string, Promise<any>>()

function fetchJson<T>(file: string): Promise<T> {
  let task = jsonCache.get(file)
  if (!task) {
    task = fetch(`${DATA_BASE}${file}`).then((res) => {
      if (!res.ok)
        throw new Error(`加载数据失败：${file} (${res.status})`)
      return res.json()
    })
    jsonCache.set(file, task)
  }
  return task as Promise<T>
}

let indexPromise: Promise<IndexFile> | null = null
let indexValue: IndexFile | null = null

/** L1：version.json → index.<hash>.json */
export function loadIndex(): Promise<IndexFile> {
  indexPromise ??= (async () => {
    const version = await fetchJson<{ buildId: string, index: string }>('version.json')
    indexValue = await fetchJson<IndexFile>(version.index)
    return indexValue
  })()
  return indexPromise
}

/** 已缓存的 L1 索引（同步读取）。首页已经加载过 index，跳进套页时用它首帧就渲染出套信息与占位网格 */
export function peekIndex(): IndexFile | null {
  return indexValue
}

/** L2：每套的 meta */
export function loadMeta(metaFile: string): Promise<SetMeta> {
  return fetchJson<SetMeta>(metaFile)
}

/** L3：数据分片 */
export function loadChunk(file: string): Promise<ChunkFile> {
  return fetchJson<ChunkFile>(file)
}
