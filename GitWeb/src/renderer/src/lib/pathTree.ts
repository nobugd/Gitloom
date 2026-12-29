/**
 * Shared slash-delimited hierarchy builder used by both the Local/Remote
 * branch tree and the IDE Workbench project file explorer.
 */

export interface PathTreeFolder<T> {
  kind: 'folder'
  name: string
  path: string
  count: number
  containsPinned: boolean
  children: PathTreeNode<T>[]
}

export interface PathTreeLeaf<T> {
  kind: 'leaf'
  name: string
  fullPath: string
  pinned: boolean
  item: T
}

export type PathTreeNode<T> = PathTreeFolder<T> | PathTreeLeaf<T>

export function buildPathTree<T>(
  items: T[],
  getPath: (item: T) => string,
  options?: {
    isPinned?: (item: T) => boolean
    /** When true, folders sort ahead of sibling files (ideal for file trees). */
    foldersFirst?: boolean
  }
): PathTreeNode<T>[] {
  type Builder = {
    folders: Map<string, Builder>
    leaves: PathTreeLeaf<T>[]
  }

  const root: Builder = { folders: new Map(), leaves: [] }
  const isPinned = options?.isPinned
  const foldersFirst = options?.foldersFirst ?? false

  for (const item of items) {
    const fullPath = getPath(item)
    const parts = fullPath.split('/').filter(Boolean)
    if (parts.length === 0) continue

    let cursor = root
    for (let i = 0; i < parts.length - 1; i++) {
      const segment = parts[i]
      let next = cursor.folders.get(segment)
      if (!next) {
        next = { folders: new Map(), leaves: [] }
        cursor.folders.set(segment, next)
      }
      cursor = next
    }

    cursor.leaves.push({
      kind: 'leaf',
      name: parts[parts.length - 1],
      fullPath,
      pinned: isPinned ? isPinned(item) : false,
      item
    })
  }

  function finalize(
    builder: Builder,
    prefix: string
  ): { nodes: PathTreeNode<T>[]; count: number; containsPinned: boolean } {
    const folderNodes: PathTreeFolder<T>[] = []
    let count = 0
    let containsPinned = false

    for (const [name, child] of builder.folders.entries()) {
      const path = prefix ? `${prefix}/${name}` : name
      const sub = finalize(child, path)
      count += sub.count
      if (sub.containsPinned) containsPinned = true
      folderNodes.push({
        kind: 'folder',
        name,
        path,
        count: sub.count,
        containsPinned: sub.containsPinned,
        children: sub.nodes
      })
    }

    folderNodes.sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }))
    const leaves = [...builder.leaves].sort((a, b) => {
      if (a.pinned !== b.pinned) return a.pinned ? -1 : 1
      return a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
    })

    for (const leaf of leaves) {
      count++
      if (leaf.pinned) containsPinned = true
    }

    if (foldersFirst) {
      return { nodes: [...folderNodes, ...leaves], count, containsPinned }
    }

    const pinnedLeaves = leaves.filter((l) => l.pinned)
    const otherLeaves = leaves.filter((l) => !l.pinned)
    return {
      nodes: [...pinnedLeaves, ...folderNodes, ...otherLeaves],
      count,
      containsPinned
    }
  }

  return finalize(root, '').nodes
}
