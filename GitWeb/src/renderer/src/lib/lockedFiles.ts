import { pathKey } from './path'

const STORAGE_KEY = 'gitloom.lockedFiles.v1'

type LockedMap = Record<string, string[]>

function readMap(): LockedMap {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    if (!parsed || typeof parsed !== 'object') return {}
    return parsed as LockedMap
  } catch {
    return {}
  }
}

function writeMap(map: LockedMap): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Storage may be unavailable in restricted contexts or unit tests.
  }
}

export function loadLockedFiles(repoPath: string): string[] {
  const list = readMap()[pathKey(repoPath)]
  if (!Array.isArray(list)) return []
  return Array.from(new Set(list.filter((item): item is string => typeof item === 'string' && item.length > 0)))
}

export function saveLockedFiles(repoPath: string, paths: string[]): void {
  const map = readMap()
  const key = pathKey(repoPath)
  const clean = Array.from(new Set(paths.filter(Boolean)))
  if (clean.length === 0) delete map[key]
  else map[key] = clean
  writeMap(map)
}
