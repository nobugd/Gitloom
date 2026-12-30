import { pathKey } from './path'

// Legacy storage from before locks moved to the main process. Read and clean
// only: the source of truth is now git:lockedFiles / git:setLockedFiles.
const LEGACY_STORAGE_KEY = 'gitloom.lockedFiles.v1'

type LockedMap = Record<string, string[]>

function readLegacyMap(): LockedMap {
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' ? (parsed as LockedMap) : {}
  } catch {
    return {}
  }
}

function writeLegacyMap(map: LockedMap): void {
  try {
    localStorage.setItem(LEGACY_STORAGE_KEY, JSON.stringify(map))
  } catch {
    // Storage may be unavailable in restricted contexts or unit tests.
  }
}

export function loadLockedFiles(repoPath: string): string[] {
  const list = readLegacyMap()[pathKey(repoPath)]
  if (!Array.isArray(list)) return []
  return Array.from(new Set(list.filter((item): item is string => typeof item === 'string' && item.length > 0)))
}

export function clearLockedFiles(repoPath: string): void {
  const map = readLegacyMap()
  delete map[pathKey(repoPath)]
  writeLegacyMap(map)
}
