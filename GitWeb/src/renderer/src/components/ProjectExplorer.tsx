import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  Folder,
  FolderOpen,
  Loader2,
  LocateFixed,
  PanelLeftClose,
  RefreshCw,
  Search
} from 'lucide-react'
import { useShallow } from 'zustand/react/shallow'
import { useFileDrafts } from './preview/FileDraftGuard'
import FileTypeIcon from './FileTypeIcon'
import { useRepoStore } from '../store/repoStore'
import { useWorkbenchLayoutStore } from '../store/workbenchLayoutStore'
import { buildPathTree, type PathTreeNode } from '../lib/pathTree'
import { basename, displayFolder, joinPath } from '../lib/path'
import { isConflicted, type StatusEntry } from '../../../shared/git'
import { useT } from '../lib/i18n'
import FileContextMenu, { ancestorFolders, type FileContextMenuTarget } from './FileContextMenu'
import { prefersReducedMotion } from '../lib/disintegrate'

function entryStatusCode(entry: StatusEntry): string {
  if (isConflicted(entry)) return '!'
  if (entry.index === '?' && entry.worktree === '?') return 'U'
  const raw = entry.worktree !== ' ' ? entry.worktree : entry.index
  return raw === ' ' || raw === '?' ? 'M' : raw
}

function statusInkClass(code?: string): string {
  if (!code) return ''
  if (code === 'A') return 'text-success-green'
  if (code === 'D') return 'text-danger-red'
  if (code === '!' || code === 'M') return 'text-warning-amber'
  if (code === 'U') return 'text-command-blue'
  return 'text-secondary-text'
}

const DEPTH_STEP = 18
const BASE_PAD = 8
const REPO_ENTRY_DRAG_TYPE = 'application/x-gitloom-repo-entry'

interface ExplorerClipboard {
  /** Copy leaves the entry in place; cut moves it on paste. */
  mode: 'copy' | 'cut'
  /** Repository-relative path of the file or folder being transferred. */
  path: string
  /** Repository the path belongs to, so switching repos never pastes a stale entry. */
  repo: string
}

function normalizeEntryPath(path: string): string {
  return path.replace(/\\/g, '/').replace(/\/+$/, '')
}

function movedEntryPath(path: string, source: string, destDir: string): string {
  const sourcePath = normalizeEntryPath(source)
  const name = sourcePath.slice(sourcePath.lastIndexOf('/') + 1)
  const destination = normalizeEntryPath(destDir)
  const target = destination ? `${destination}/${name}` : name
  if (path === sourcePath) return target
  if (path.startsWith(`${sourcePath}/`)) return target + path.slice(sourcePath.length)
  return path
}

function canDropInto(source: string, destDir: string): boolean {
  const sourcePath = normalizeEntryPath(source)
  const destination = normalizeEntryPath(destDir)
  if (!sourcePath) return false
  if (destination === sourcePath || destination.startsWith(`${sourcePath}/`)) return false
  const parent = sourcePath.includes('/') ? sourcePath.slice(0, sourcePath.lastIndexOf('/')) : ''
  return parent !== destination
}

export default function ProjectExplorer({ onCollapsePane }: { onCollapsePane?: () => void }): JSX.Element {
  const repoPath = useRepoStore((s) => s.currentRepoPath)
  // 只在草稿文件集合变化时更新树，避免每次按键重绘整个项目。
  const dirtyFiles = useFileDrafts(useShallow((drafts) => new Set(drafts.keys())))
  const status = useRepoStore((s) => s.status)
  const selectedFile = useWorkbenchLayoutStore((s) => s.selectedProjectFile)
  const setSelectedFile = useWorkbenchLayoutStore((s) => s.setSelectedProjectFile)
  const t = useT().topBar

  const [files, setFiles] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => new Set())
  const [menu, setMenu] = useState<{ x: number; y: number; target: FileContextMenuTarget } | null>(null)
  const [clipboard, setClipboard] = useState<ExplorerClipboard | null>(null)
  const [draggingPath, setDraggingPath] = useState<string | null>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)
  const requestIdRef = useRef(0)
  const searchButtonRef = useRef<HTMLButtonElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const pendingRevealRef = useRef<string | null>(null)
  const [revealNonce, setRevealNonce] = useState(0)

  const loadFiles = useCallback(async () => {
    if (!repoPath) return
    const reqId = ++requestIdRef.current
    setLoading(true)
    try {
      const list = await window.api.git.listFiles(repoPath)
      if (reqId !== requestIdRef.current) return
      setFiles(list)
    } catch {
      if (reqId === requestIdRef.current) setFiles([])
    } finally {
      if (reqId === requestIdRef.current) setLoading(false)
    }
  }, [repoPath])

  useEffect(() => {
    if (!repoPath) return
    const reqId = ++requestIdRef.current
    let active = true
    window.api.git
      .listFiles(repoPath)
      .then((list) => {
        if (active && reqId === requestIdRef.current) setFiles(list)
      })
      .catch(() => {
        if (active && reqId === requestIdRef.current) setFiles([])
      })
    return () => {
      active = false
    }
  }, [repoPath])

  const statusMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const entry of status?.entries ?? []) {
      map.set(entry.path, entryStatusCode(entry))
    }
    return map
  }, [status])

  const needle = query.trim().toLowerCase()
  const filteredFiles = useMemo(
    () => (needle ? files.filter((p) => p.toLowerCase().includes(needle)) : files),
    [files, needle]
  )

  const tree = useMemo(
    () =>
      buildPathTree(filteredFiles, (p) => p, {
        foldersFirst: true,
        isPinned: (p) => statusMap.has(p)
      }),
    [filteredFiles, statusMap]
  )

  const repoName = repoPath ? basename(repoPath) : t.projectFiles
  const activeClipboard = clipboard && clipboard.repo === repoPath ? clipboard : null

  useEffect(() => {
    if (searchOpen) searchInputRef.current?.focus()
  }, [searchOpen])

  useLayoutEffect(() => {
    const pending = pendingRevealRef.current
    if (!pending || !listRef.current) return
    const row = Array.from(listRef.current.querySelectorAll<HTMLElement>('[data-project-file]')).find(
      (el) => el.dataset.projectFile === pending
    )
    if (!row) return
    pendingRevealRef.current = null
    row.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    // files, query and expandedFolders are the render triggers that make the target row available.
    // oxlint-disable-next-line react/exhaustive-effect-dependencies
  }, [revealNonce, selectedFile, files, query, expandedFolders])

  function revealSelectedFile(): void {
    if (!selectedFile) return
    const target = selectedFile.replace(/\\/g, '/')
    setQuery('')
    setExpandedFolders((prev) => {
      const next = new Set(prev)
      for (const folder of ancestorFolders(target)) next.add(folder)
      return next
    })
    pendingRevealRef.current = target
    setRevealNonce((n) => n + 1)
  }

  function toggleFolder(path: string): void {
    setExpandedFolders((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  function reportFileError(err: unknown): void {
    useRepoStore.getState().setError(err instanceof Error ? err.message : String(err))
  }

  async function copyText(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text)
    } catch (err) {
      reportFileError(err)
    }
  }

  async function refreshAfterFileChange(): Promise<void> {
    await loadFiles()
    try {
      await useRepoStore.getState().refreshStatus()
    } catch (err) {
      reportFileError(err)
    }
  }

  function openContextMenu(e: React.MouseEvent, target: FileContextMenuTarget): void {
    e.preventDefault()
    e.stopPropagation()
    setMenu({ x: e.clientX, y: e.clientY, target })
  }

  function stageClipboard(mode: 'copy' | 'cut', path: string): void {
    if (!repoPath) return
    setClipboard({ mode, path, repo: repoPath })
    setMenu(null)
  }

  async function showInExplorer(path: string): Promise<void> {
    if (!repoPath) return
    try {
      await window.api.shell.showItemInFolder(repoPath, path)
    } catch (err) {
      reportFileError(err)
    }
  }

  async function deleteEntry(path: string): Promise<void> {
    if (!repoPath) return
    try {
      await window.api.fs.deleteRepoEntry(repoPath, path)
      if (clipboard?.repo === repoPath && clipboard.path === path) setClipboard(null)
      const deletedPath = normalizeEntryPath(path)
      if (selectedFile && (normalizeEntryPath(selectedFile) === deletedPath || normalizeEntryPath(selectedFile).startsWith(`${deletedPath}/`))) {
        setSelectedFile(null)
      }
      await refreshAfterFileChange()
    } catch (err) {
      reportFileError(err)
    }
  }

  async function moveEntry(source: string, destDir: string): Promise<void> {
    if (!repoPath || !canDropInto(source, destDir)) return
    try {
      await window.api.fs.moveRepoEntry(repoPath, source, destDir)
      if (clipboard?.repo === repoPath && clipboard.mode === 'cut' && clipboard.path === source) setClipboard(null)
      if (selectedFile) {
        const updated = movedEntryPath(selectedFile, source, destDir)
        if (updated !== selectedFile) setSelectedFile(updated)
      }
      const destination = normalizeEntryPath(destDir)
      if (destination) {
        setExpandedFolders((prev) => (prev.has(destination) ? prev : new Set(prev).add(destination)))
      }
      await refreshAfterFileChange()
    } catch (err) {
      reportFileError(err)
    }
  }

  async function pasteInto(destDir: string): Promise<void> {
    if (!repoPath || !activeClipboard) return
    if (activeClipboard.mode === 'cut') {
      await moveEntry(activeClipboard.path, destDir)
      return
    }
    try {
      await window.api.fs.copyRepoEntry(repoPath, activeClipboard.path, destDir)
      const destination = normalizeEntryPath(destDir)
      if (destination) {
        setExpandedFolders((prev) => (prev.has(destination) ? prev : new Set(prev).add(destination)))
      }
      await refreshAfterFileChange()
    } catch (err) {
      reportFileError(err)
    }
  }

  function startDrag(e: React.DragEvent<HTMLElement>, path: string): void {
    e.stopPropagation()
    e.dataTransfer.setData(REPO_ENTRY_DRAG_TYPE, path)
    e.dataTransfer.effectAllowed = 'move'
    setDraggingPath(path)
    setMenu(null)
  }

  function endDrag(): void {
    setDraggingPath(null)
    setDropTarget(null)
  }

  function dragOver(e: React.DragEvent<HTMLElement>, destDir: string): void {
    if (!draggingPath || !canDropInto(draggingPath, destDir)) return
    e.preventDefault()
    e.stopPropagation()
    e.dataTransfer.dropEffect = 'move'
    if (dropTarget !== destDir) setDropTarget(destDir)
  }

  function dragLeave(e: React.DragEvent<HTMLElement>, destDir: string): void {
    const next = e.relatedTarget
    if (next instanceof Node && e.currentTarget.contains(next)) return
    setDropTarget((current) => (current === destDir ? null : current))
  }

  function drop(e: React.DragEvent<HTMLElement>, destDir: string): void {
    e.preventDefault()
    e.stopPropagation()
    const source = e.dataTransfer.getData(REPO_ENTRY_DRAG_TYPE) || draggingPath
    setDropTarget(null)
    setDraggingPath(null)
    if (source) void moveEntry(source, destDir)
  }

  function renderNodes(nodes: PathTreeNode<string>[], depth: number): JSX.Element[] {
    return nodes.map((node) => {
      const padLeft = BASE_PAD + depth * DEPTH_STEP
      if (node.kind === 'folder') {
        const expanded = needle ? true : expandedFolders.has(node.path)
        const cutting = activeClipboard?.mode === 'cut' && activeClipboard.path === node.path
        return (
          <li key={`dir:${node.path}`}>
            <button
              type="button"
              onClick={() => toggleFolder(node.path)}
              onContextMenu={(e) => openContextMenu(e, { path: node.path, kind: 'folder' })}
              draggable
              onDragStart={(e) => startDrag(e, node.path)}
              onDragEnd={endDrag}
              onDragOver={(e) => dragOver(e, node.path)}
              onDragLeave={(e) => dragLeave(e, node.path)}
              onDrop={(e) => drop(e, node.path)}
              aria-expanded={expanded}
              style={{ paddingLeft: padLeft }}
              className={`nl-tree-row w-full text-left text-[12.5px] text-secondary-text hover:text-primary-text ${
                dropTarget === node.path ? 'bg-command-blue-soft text-primary-text ring-1 ring-inset ring-command-blue/60' : ''
              } ${cutting ? 'opacity-55' : ''} ${draggingPath === node.path ? 'opacity-45' : ''}`}
            >
              <span className="flex items-center justify-center text-tertiary-text">
                {expanded ? <ChevronDown size={13} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
              </span>
              <span className="flex items-center justify-center text-tertiary-text">
                {expanded ? (
                  <FolderOpen size={14} strokeWidth={1.6} aria-hidden />
                ) : (
                  <Folder size={14} strokeWidth={1.6} aria-hidden />
                )}
              </span>
              <span className="truncate text-primary-text/90">{node.name}</span>
              <span className="col-span-2 flex items-center justify-self-end gap-1 pr-1.5">
                {node.containsPinned && <span className="size-1.5 rounded-full bg-warning-amber" aria-hidden />}
                <span className="text-[10.5px] tabular-nums text-tertiary-text/75">{node.count}</span>
              </span>
            </button>
            {expanded && (
              <div className="nl-tree-group">
                <span className="nl-tree-guide" style={{ left: padLeft + 7 }} aria-hidden />
                <ul className="flex flex-col">{renderNodes(node.children, depth + 1)}</ul>
              </div>
            )}
          </li>
        )
      }

      const filePath = node.fullPath
      const code = statusMap.get(filePath)
      const active = selectedFile === filePath
      const cutting = activeClipboard?.mode === 'cut' && activeClipboard.path === filePath

      return (
        <li key={`file:${filePath}`}>
          <button
            type="button"
            onClick={() => setSelectedFile(filePath)}
            onContextMenu={(e) => openContextMenu(e, { path: filePath, kind: 'file' })}
            draggable
            onDragStart={(e) => startDrag(e, filePath)}
            onDragEnd={endDrag}
            data-project-file={filePath.replace(/\\/g, '/')}
            style={{ paddingLeft: padLeft }}
            title={filePath}
            aria-current={active ? 'true' : undefined}
            className={`nl-tree-row w-full text-left text-[12.5px] ${
              active ? 'is-active text-primary-text font-medium' : 'text-secondary-text hover:text-primary-text'
            } ${cutting ? 'opacity-55' : ''} ${draggingPath === filePath ? 'opacity-45' : ''}`}
          >
            <span aria-hidden className="text-center text-command-blue">{dirtyFiles.has(repoPath + '\0' + filePath) && '●'}</span>
            <span className="flex items-center justify-center">
              <FileTypeIcon path={node.name} size={14} strokeWidth={1.6} />
            </span>
            <span className={`truncate ${code ? statusInkClass(code) : ''}`}>{node.name}</span>
            {code ? (
              <span className={`pr-1 font-mono text-[10px] font-semibold ${statusInkClass(code)}`}>{code}</span>
            ) : (
              <span aria-hidden />
            )}
            <span aria-hidden />
          </button>
        </li>
      )
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="wb-pane-header flex h-10 shrink-0 items-center gap-1 border-b border-default-border px-3 select-none">
        <h2 className="flex min-w-0 items-baseline gap-1.5 text-[12px] font-semibold leading-4 text-primary-text">
          <span className="min-w-0 truncate">{t.projectFiles}</span>
        </h2>
        <div className="ml-auto flex min-w-0 flex-1 items-center justify-end gap-0.5">
          {searchOpen ? (
            <label className="field flex h-[26px] min-w-0 flex-1 items-center gap-1.5 px-2 py-0">
              <Search size={12} className="shrink-0 text-tertiary-text" aria-hidden />
              <input
                ref={searchInputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onBlur={() => { if (!query) setSearchOpen(false) }}
                onKeyDown={(e) => {
                  if (e.key !== 'Escape') return
                  e.preventDefault()
                  setQuery('')
                  setSearchOpen(false)
                  requestAnimationFrame(() => searchButtonRef.current?.focus())
                }}
                placeholder={t.filterProjectFiles}
                aria-label={t.filterProjectFiles}
                className="min-w-0 flex-1 bg-transparent text-caption text-primary-text outline-none placeholder:text-tertiary-text"
              />
            </label>
          ) : (
            <button
              ref={searchButtonRef}
              type="button"
              onClick={() => setSearchOpen(true)}
              title={t.filterProjectFiles}
              aria-label={t.filterProjectFiles}
              aria-expanded={searchOpen}
              className="flex size-[26px] shrink-0 items-center justify-center rounded-sm text-secondary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
            >
              <Search size={14} aria-hidden />
            </button>
          )}
          <button
            type="button"
            onClick={revealSelectedFile}
            disabled={!selectedFile}
            title={t.selectOpenedFile}
            aria-label={t.selectOpenedFile}
            className="flex size-[26px] shrink-0 items-center justify-center rounded-sm text-secondary-text transition-colors hover:bg-hover-overlay hover:text-primary-text disabled:opacity-35"
          >
            <LocateFixed size={14} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => setExpandedFolders(new Set())}
            disabled={expandedFolders.size === 0}
            title={t.collapseAllFolders}
            aria-label={t.collapseAllFolders}
            className="flex size-[26px] shrink-0 items-center justify-center rounded-sm text-secondary-text transition-colors hover:bg-hover-overlay hover:text-primary-text disabled:opacity-35"
          >
            <ChevronsDownUp size={13} aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => void loadFiles()}
            disabled={loading}
            title={t.refreshFiles}
            aria-label={t.refreshFiles}
            className="flex size-[26px] shrink-0 items-center justify-center rounded-sm text-secondary-text transition-colors hover:bg-hover-overlay hover:text-primary-text disabled:opacity-40"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : undefined} aria-hidden />
          </button>
        </div>
        {onCollapsePane && (
          <button
            type="button"
            onClick={onCollapsePane}
            title={t.toggleCommitPane}
            aria-label={t.toggleCommitPane}
            className="btn-ghost size-6 shrink-0 px-0 text-tertiary-text"
          >
            <PanelLeftClose size={14} aria-hidden />
          </button>
        )}
      </div>

      <div ref={listRef} className="min-h-0 flex-1 overflow-y-auto px-1 py-1.5">
        {loading && files.length === 0 ? (
          <div className="flex items-center justify-center gap-1.5 py-8 text-caption text-tertiary-text">
            <Loader2 size={13} className="animate-spin" aria-hidden />
            {t.loadingFile}
          </div>
        ) : filteredFiles.length === 0 ? (
          <p className="px-2.5 py-4 text-center text-caption text-tertiary-text">{t.noProjectFiles}</p>
        ) : (
          <div>
            <div
              onContextMenu={(e) => openContextMenu(e, { path: '', kind: 'folder', root: true })}
              onDragOver={(e) => dragOver(e, '')}
              onDragLeave={(e) => dragLeave(e, '')}
              onDrop={(e) => drop(e, '')}
              className={`mb-0.5 flex h-6 items-center gap-1.5 rounded-sm px-1.5 text-[12px] font-semibold text-primary-text/90 ${
                dropTarget === '' ? 'bg-command-blue-soft ring-1 ring-inset ring-command-blue/60' : ''
              }`}
            >
              <FolderOpen size={13} className="shrink-0 text-tertiary-text" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{repoName}</span>
              <span className="shrink-0 text-[10.5px] font-normal tabular-nums text-tertiary-text">
                {filteredFiles.length}
              </span>
            </div>
            <div className="nl-tree-group">
              <span className="nl-tree-guide" style={{ left: 11 }} aria-hidden />
              <ul className="flex flex-col">{renderNodes(tree, 1)}</ul>
            </div>
          </div>
        )}
      </div>
      <FileContextMenu
        open={menu !== null}
        x={menu?.x ?? 0}
        y={menu?.y ?? 0}
        target={menu?.target ?? null}
        fullPath={
          repoPath && menu?.target && !menu.target.root
            ? displayFolder(joinPath(repoPath, menu.target.path))
            : repoPath
        }
        fileExists
        onClose={() => setMenu(null)}
        onCopy={(text) => void copyText(text)}
        onCopyName={(path) => void copyText(basename(path))}
        onCopyEntry={(path) => stageClipboard('copy', path)}
        onCutEntry={(path) => stageClipboard('cut', path)}
        onPasteEntry={(dest) => void pasteInto(dest)}
        canPaste={activeClipboard !== null}
        onDeleteEntry={(path) => void deleteEntry(path)}
        onShowInExplorer={(path) => void showInExplorer(path)}
      />
    </div>
  )
}
