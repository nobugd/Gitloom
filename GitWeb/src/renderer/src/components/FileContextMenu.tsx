import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Archive, ChevronRight, ClipboardPaste, Copy, ExternalLink, FileClock, FileCode2, FolderOpen, Lock, LockOpen, Scissors, Trash2 } from 'lucide-react'
import { useT } from '../lib/i18n'
import { toIgnorePattern } from '../lib/path'

export interface FileContextMenuTarget {
  path: string
  /** Conflicted files skip ignore actions. */
  conflicted?: boolean
  /** Untracked files skip git rm --cached after ignore. */
  untracked?: boolean
  /** Known node kind when the path has no trailing slash (a project-tree folder). */
  kind?: 'file' | 'folder'
  /** The repository root: only folder paste and reveal actions apply. */
  root?: boolean
}

interface FileContextMenuProps {
  open: boolean
  x: number
  y: number
  target: FileContextMenuTarget | null
  discardPaths?: string[]
  discardLabel?: string
  stashLabel?: string
  isLocked?: boolean
  lockLabel?: string
  onClose: () => void
  onToggleLock?: (paths: string[], lock: boolean) => void
  onStash?: (paths: string[]) => void
  onDiscard?: (paths: string | string[]) => void
  onIgnore?: (patterns: string[], paths: string[], stopTracking: boolean) => void
  onCopy: (text: string) => void
  onCopyName?: (path: string) => void
  onCopyEntry?: (path: string) => void
  onCutEntry?: (path: string) => void
  onPasteEntry?: (destination: string) => void
  canPaste?: boolean
  onDeleteEntry?: (path: string) => void
  onShowInExplorer?: (path: string) => void
  onOpenDefault?: (path: string) => void
  /** Opens the working-tree source of the file in the workbench preview. */
  onOpenSource?: (path: string) => void
  fullPath: string | null
  fileExists: boolean
  /** Opens the file's timeline and line-by-line authorship. Not offered for new files. */
  onShowTimeline?: (path: string) => void
}

function ancestorFolders(filePath: string): string[] {
  // git status reports an untracked directory as a single entry ending in
  // "/" — that's the folder itself, not a file inside one, so it has no
  // ancestors to offer here (the caller handles it directly).
  if (filePath.replace(/\\/g, '/').endsWith('/')) return []
  const parts = filePath.replace(/\\/g, '/').split('/').filter(Boolean)
  if (parts.length < 2) return []
  const folders: string[] = []
  for (let i = parts.length - 1; i >= 1; i--) {
    folders.push(parts.slice(0, i).join('/'))
  }
  return folders
}

function fileExtension(filePath: string): string {
  const name = filePath.replace(/\\/g, '/').split('/').pop() ?? ''
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return ''
  return name.slice(dot)
}

const ITEM =
  'flex w-full items-center gap-2 rounded-sm px-2.5 py-[7px] text-left text-body text-primary-text transition-colors duration-75 hover:bg-hover-overlay focus-visible:bg-hover-overlay focus-visible:outline-none'
const ITEM_DANGER =
  'flex w-full items-center gap-2 rounded-sm px-2.5 py-[7px] text-left text-body text-danger-red transition-colors duration-75 hover:bg-danger-red-soft focus-visible:bg-danger-red-soft focus-visible:outline-none'
const PANEL =
  'rounded-md border border-default-border bg-obsidian-panel p-1 shadow-floating'

function Separator(): JSX.Element {
  return <hr className="my-1 h-px border-0 bg-default-border" />
}

function FileContextMenu({
  open,
  x,
  y,
  target,
  discardPaths,
  discardLabel,
  stashLabel,
  isLocked = false,
  lockLabel,
  onClose,
  onToggleLock,
  onStash,
  onDiscard,
  onIgnore,
  onCopy,
  onCopyName,
  onCopyEntry,
  onCutEntry,
  onPasteEntry,
  canPaste = false,
  onDeleteEntry,
  onShowInExplorer,
  onOpenDefault,
  onOpenSource,
  fullPath,
  fileExists,
  onShowTimeline
}: FileContextMenuProps): JSX.Element | null {
  const ref = useRef<HTMLDivElement>(null)
  const folderRowRef = useRef<HTMLDivElement>(null)
  const t = useT().ui
  const g = useT().graph
  const [folderOpen, setFolderOpen] = useState(false)
  const [submenuLeft, setSubmenuLeft] = useState(true)
  const [pos, setPos] = useState({ left: x, top: y })
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useLayoutEffect(() => {
    if (!open) {
      // oxlint-disable-next-line react/set-state-in-effect -- the submenu closes with the menu; the rest of this layout effect measures it
      setFolderOpen(false)
      return
    }
    const el = ref.current
    if (!el) {
      setPos({ left: x, top: y })
      return
    }
    const rect = el.getBoundingClientRect()
    const left = Math.min(x, window.innerWidth - rect.width - 8)
    const top = Math.min(y, window.innerHeight - rect.height - 8)
    setPos({ left: Math.max(8, left), top: Math.max(8, top) })
  }, [open, x, y])

  useEffect(() => {
    if (!open || !folderOpen || !folderRowRef.current) return
    const row = folderRowRef.current.getBoundingClientRect()
    const submenuWidth = 200
    setSubmenuLeft(row.right + submenuWidth + 8 < window.innerWidth)
  }, [open, folderOpen])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent): void {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      const root = ref.current
      if (!root) return
      const items = Array.from(
        root.querySelectorAll<HTMLElement>(
          ':scope > [role="menuitem"]:not([disabled]), :scope > .relative > [role="menuitem"]:not([disabled])'
        )
      )
      if (items.length === 0) return
      const index = items.indexOf(document.activeElement as HTMLElement)

      if (e.key === 'ArrowDown') {
        e.preventDefault()
        const next = index < 0 ? 0 : (index + 1) % items.length
        items[next].focus()
        return
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault()
        const next = index < 0 ? items.length - 1 : (index - 1 + items.length) % items.length
        items[next].focus()
        return
      }
      if (e.key === 'Home') {
        e.preventDefault()
        items[0].focus()
        return
      }
      if (e.key === 'End') {
        e.preventDefault()
        items[items.length - 1].focus()
        return
      }
      if (e.key === 'ArrowRight' && document.activeElement === items.find((el) => el.getAttribute('aria-haspopup') === 'menu')) {
        e.preventDefault()
        setFolderOpen(true)
      }
      if (e.key === 'ArrowLeft' && folderOpen) {
        e.preventDefault()
        setFolderOpen(false)
      }
    }
    function onPointer(e: MouseEvent): void {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('keydown', onKey)
    document.addEventListener('mousedown', onPointer)

    // Focus first actionable item when the menu opens.
    requestAnimationFrame(() => {
      const first = ref.current?.querySelector<HTMLElement>('[role="menuitem"]:not([disabled])')
      first?.focus()
    })

    return () => {
      document.removeEventListener('keydown', onKey)
      document.removeEventListener('mousedown', onPointer)
    }
  }, [open, onClose, folderOpen])

  useEffect(() => {
    return () => {
      if (closeTimer.current) clearTimeout(closeTimer.current)
    }
  }, [])

  if (!open || !target) return null

  const isRoot = Boolean(target.root)
  const isDirectory = target.kind ? target.kind === 'folder' : target.path.replace(/\\/g, '/').endsWith('/')
  const folders = ancestorFolders(target.path)
  const ext = isDirectory || isRoot ? '' : fileExtension(target.path)
  const relativeNative = target.path.replace(/\//g, '\\')
  const canIgnore = !target.conflicted

  function run(action: () => void): void {
    action()
    onClose()
  }

  function openFolderSubmenu(): void {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    setFolderOpen(true)
  }

  function scheduleCloseFolderSubmenu(): void {
    if (closeTimer.current) clearTimeout(closeTimer.current)
    closeTimer.current = setTimeout(() => setFolderOpen(false), 160)
  }

  const batchDiscard = discardPaths && discardPaths.length > 1 ? discardPaths : null
  const stashTargets = batchDiscard ?? [target.path]
  const showLock = Boolean(onToggleLock && !target.conflicted)
  const showStash = Boolean(onStash && !target.conflicted)
  const hasTopActions = showLock || showStash || Boolean(onDiscard)
  const showTimeline = Boolean(onShowTimeline && !target.untracked && !isDirectory && !isRoot)
  const showIgnore = Boolean(canIgnore && onIgnore && !isRoot)
  const hasEntryActions = Boolean(
    !isRoot && (onCopyEntry || onCutEntry || (isDirectory && onPasteEntry) || onDeleteEntry)
  )
  const hasGitSections = Boolean(hasTopActions || showTimeline || showIgnore)
  const hasFileActions = Boolean(fileExists && (onOpenSource || onShowInExplorer || onOpenDefault))

  return (
    <div
      ref={ref}
      role="menu"
      className={`fixed z-50 min-w-[268px] ${PANEL}`}
      style={{ left: pos.left, top: pos.top }}
    >
      {showLock && onToggleLock && (
        <button
          type="button"
          role="menuitem"
          className={ITEM}
          onClick={() => run(() => onToggleLock(stashTargets, !isLocked))}
        >
          {isLocked ? (
            <LockOpen size={14} className="shrink-0 text-warning-amber" aria-hidden />
          ) : (
            <Lock size={14} className="shrink-0 text-warning-amber" aria-hidden />
          )}
          <span>{lockLabel ?? target.path}</span>
        </button>
      )}
      {showStash && onStash && (
        <button
          type="button"
          role="menuitem"
          className={ITEM}
          onClick={() => run(() => onStash(stashTargets))}
        >
          <Archive size={14} className="shrink-0 text-secondary-text" aria-hidden />
          <span>{stashLabel ?? target.path}</span>
        </button>
      )}
      {onDiscard && (
        <button
          type="button"
          role="menuitem"
          className={ITEM_DANGER}
          onClick={() => run(() => onDiscard(batchDiscard ?? target.path))}
        >
          <Trash2 size={14} className="shrink-0 opacity-90" aria-hidden />
          <span>{batchDiscard && discardLabel ? discardLabel : t.discardChanges}</span>
        </button>
      )}

      {showTimeline && onShowTimeline && (
        <>
          {hasTopActions && <Separator />}
          <button type="button" role="menuitem" className={ITEM} onClick={() => run(() => onShowTimeline(target.path))}>
            <FileClock size={14} className="shrink-0 text-secondary-text" aria-hidden />
            <span>{g.fileInsight}</span>
          </button>
        </>
      )}

      {showIgnore && onIgnore && (
        <>
          <Separator />
          <button
            type="button"
            role="menuitem"
            className={ITEM}
            onClick={() =>
              run(() => onIgnore([toIgnorePattern(target.path)], [target.path], !target.untracked))
            }
          >
            {isDirectory ? t.ignoreFolder : t.ignoreFile}
          </button>

          {folders.length > 0 && (
            <div
              ref={folderRowRef}
              className="relative"
              onMouseEnter={openFolderSubmenu}
              onMouseLeave={scheduleCloseFolderSubmenu}
            >
              <button
                type="button"
                role="menuitem"
                aria-haspopup="menu"
                aria-expanded={folderOpen}
                className={`${ITEM} ${folderOpen ? 'bg-hover-overlay' : ''}`}
                onClick={() => setFolderOpen((v) => !v)}
              >
                <span className="min-w-0 flex-1 truncate">{t.ignoreFolder}</span>
                <ChevronRight size={14} className="shrink-0 text-tertiary-text" aria-hidden />
              </button>

              {folderOpen && (
                <div
                  role="menu"
                  tabIndex={-1}
                  className={`absolute top-0 z-50 min-w-[180px] ${PANEL} ${
                    submenuLeft ? 'left-full ml-1' : 'right-full mr-1'
                  }`}
                  onMouseEnter={openFolderSubmenu}
                  onMouseLeave={scheduleCloseFolderSubmenu}
                >
                  {folders.map((folder) => (
                    <button
                      key={folder}
                      type="button"
                      role="menuitem"
                      className={ITEM}
                      onClick={() =>
                        run(() => onIgnore([toIgnorePattern(`${folder}/`)], [target.path], !target.untracked))
                      }
                    >
                      /{folder}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {ext && (
            <button
              type="button"
              role="menuitem"
              className={ITEM}
              onClick={() => run(() => onIgnore([`*${ext}`], [target.path], !target.untracked))}
            >
              {t.ignoreExtension(ext)}
            </button>
          )}
        </>
      )}

      {hasEntryActions && (
        <>
          {hasGitSections && <Separator />}
          {onCopyEntry && (
            <button type="button" role="menuitem" className={ITEM} onClick={() => run(() => onCopyEntry(target.path))}>
              <Copy size={14} className="shrink-0 text-secondary-text" aria-hidden />
              <span>{t.copyEntry}</span>
            </button>
          )}
          {onCutEntry && (
            <button type="button" role="menuitem" className={ITEM} onClick={() => run(() => onCutEntry(target.path))}>
              <Scissors size={14} className="shrink-0 text-secondary-text" aria-hidden />
              <span>{t.cutEntry}</span>
            </button>
          )}
          {isDirectory && onPasteEntry && (
            <button
              type="button"
              role="menuitem"
              disabled={!canPaste}
              className={`${ITEM} disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent`}
              onClick={() => canPaste && run(() => onPasteEntry(target.path))}
            >
              <ClipboardPaste size={14} className="shrink-0 text-secondary-text" aria-hidden />
              <span>{t.pasteEntry}</span>
            </button>
          )}
          {onDeleteEntry && (
            <button
              type="button"
              role="menuitem"
              className={ITEM_DANGER}
              onClick={() => run(() => onDeleteEntry(target.path))}
            >
              <Trash2 size={14} className="shrink-0 opacity-90" aria-hidden />
              <span>{t.delete}</span>
            </button>
          )}
        </>
      )}

      {isRoot && onPasteEntry && (
        <button
          type="button"
          role="menuitem"
          disabled={!canPaste}
          className={`${ITEM} disabled:cursor-default disabled:opacity-40 disabled:hover:bg-transparent`}
          onClick={() => canPaste && run(() => onPasteEntry(target.path))}
        >
          <ClipboardPaste size={14} className="shrink-0 text-secondary-text" aria-hidden />
          <span>{t.pasteEntry}</span>
        </button>
      )}

      {!isRoot && (
        <>
          {(hasGitSections || hasEntryActions) && <Separator />}
          <button type="button" role="menuitem" className={ITEM} onClick={() => run(() => onCopy(fullPath ?? target.path))}>
            {t.copyFullPath}
          </button>
          <button type="button" role="menuitem" className={ITEM} onClick={() => run(() => onCopy(relativeNative))}>
            {t.copyRelativePath}
          </button>
          {onCopyName && (
            <button type="button" role="menuitem" className={ITEM} onClick={() => run(() => onCopyName(target.path))}>
              {t.copyFileName}
            </button>
          )}
        </>
      )}

      {hasFileActions && (
        <>
          {(hasGitSections || hasEntryActions || (isRoot && onPasteEntry)) && <Separator />}
          {onOpenSource && !isDirectory && !isRoot && (
            <button
              type="button"
              role="menuitem"
              className={ITEM}
              onClick={() => run(() => onOpenSource(target.path))}
            >
              <FileCode2 size={14} className="shrink-0 text-secondary-text" aria-hidden />
              <span>{t.openSourceFile}</span>
            </button>
          )}
          {onShowInExplorer && (
            <button
              type="button"
              role="menuitem"
              className={ITEM}
              onClick={() => run(() => onShowInExplorer(target.path))}
            >
              <FolderOpen size={14} className="shrink-0 text-secondary-text" aria-hidden />
              <span>{t.showInExplorer}</span>
            </button>
          )}
          {onOpenDefault && (
            <button
              type="button"
              role="menuitem"
              className={ITEM}
              onClick={() => run(() => onOpenDefault(target.path))}
            >
              <ExternalLink size={14} className="shrink-0 text-secondary-text" aria-hidden />
              <span>{t.openDefault}</span>
            </button>
          )}
        </>
      )}
    </div>
  )
}

export default FileContextMenu
export { toIgnorePattern, ancestorFolders, fileExtension }
