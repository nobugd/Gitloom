import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Archive,
  ArrowDownToLine,
  Bot,
  ChevronRight,
  ChevronsDownUp,
  CircleHelp,
  FileCode2,
  FileText,
  Loader2,
  PackageOpen,
  Trash2
} from 'lucide-react'
import { splitStatus, useRepoStore } from '../store/repoStore'
import { isAiConfigured, useAiStore } from '../store/aiStore'
import { useWorkbenchLayoutStore } from '../store/workbenchLayoutStore'
import ConfirmDialog from '../components/ConfirmDialog'
import DiffViewer from '../components/DiffViewer'
import EmptyState from '../components/EmptyState'
import { splitPatchByFile } from '../../../shared/patch'
import type { StashEntry } from '../../../shared/git'
import { useT } from '../lib/i18n'

interface StashExpanded {
  loading: boolean
  files: { path: string; diff: string }[]
  error: string | null
}

const CODE_EXT = /\.(c|cc|cpp|cs|css|go|h|hpp|html|java|js|jsx|json|kt|mjs|py|rs|scss|sh|sql|svelte|toml|ts|tsx|vue|xml|yaml|yml)$/i

function splitFilePath(path: string): { name: string; dir: string } {
  const slash = path.lastIndexOf('/')
  return slash < 0 ? { name: path, dir: '' } : { name: path.slice(slash + 1), dir: path.slice(0, slash) }
}

function parseStashMessage(message: string): { title: string; branch: string | null } {
  const onMatch = /^(?:WIP on|On)\s+([^:]+):\s*(.*)$/i.exec(message.trim())
  if (onMatch) {
    const branch = onMatch[1].trim()
    const rest = onMatch[2].trim()
    return { title: rest || message, branch }
  }
  return { title: message, branch: null }
}

function formatStashTime(iso?: string): string | null {
  if (!iso) return null
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const pad = (n: number): string => String(n).padStart(2, '0')
  return `${date.getFullYear()}/${pad(date.getMonth() + 1)}/${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function StashesView({ embedded = false }: { embedded?: boolean }): JSX.Element {
  const stashes = useRepoStore((s) => s.stashes)
  const status = useRepoStore((s) => s.status)
  const isBusy = useRepoStore((s) => s.isBusy)
  const pushStash = useRepoStore((s) => s.pushStash)
  const applyStash = useRepoStore((s) => s.applyStash)
  const popStash = useRepoStore((s) => s.popStash)
  const dropStash = useRepoStore((s) => s.dropStash)
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const aiSettings = useAiStore((s) => s.settings)
  const apiKey = useAiStore((s) => s.apiKey)
  const askAsTeacher = useAiStore((s) => s.askAsTeacher)
  const isAiBusy = useAiStore((s) => s.isBusy)

  const selectedStashDiff = useWorkbenchLayoutStore((s) => s.selectedStashDiff)
  const setSelectedStashDiff = useWorkbenchLayoutStore((s) => s.setSelectedStashDiff)

  const [message, setMessage] = useState('')
  const [dropTarget, setDropTarget] = useState<StashEntry | null>(null)
  const [popTarget, setPopTarget] = useState<StashEntry | null>(null)
  const [expanded, setExpanded] = useState<Record<string, StashExpanded>>({})
  const [localDiff, setLocalDiff] = useState<{ stashHash: string; stashRef: string; title: string; path: string; diff: string } | null>(null)
  const [menu, setMenu] = useState<{ x: number; y: number; stash: StashEntry } | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const t = useT().stashes

  useEffect(() => {
    if (!menu) return
    function onPointerDown(e: PointerEvent): void {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(null)
    }
    function onKeyDown(e: KeyboardEvent): void {
      if (e.key === 'Escape') setMenu(null)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menu])

  const { staged, unstaged, conflicted } = splitStatus(status)
  const hasChanges = staged.length + unstaged.length + conflicted.length > 0
  const aiReady = isAiConfigured(aiSettings, apiKey)
  const expandedCount = Object.keys(expanded).length
  const activeDiff = embedded ? selectedStashDiff : localDiff

  async function toggleExpand(stash: StashEntry): Promise<void> {
    if (expanded[stash.hash]) {
      setExpanded((prev) => {
        const next = { ...prev }
        delete next[stash.hash]
        return next
      })
      return
    }
    if (!currentRepoPath) return
    setExpanded((prev) => ({ ...prev, [stash.hash]: { loading: true, files: [], error: null } }))
    try {
      const files = splitPatchByFile(await window.api.git.stashPatch(currentRepoPath, stash.ref))
      setExpanded((prev) => (prev[stash.hash] ? { ...prev, [stash.hash]: { loading: false, files, error: null } } : prev))
      if (!embedded && files[0] && !localDiff) {
        const { title } = parseStashMessage(stash.message)
        setLocalDiff({ stashHash: stash.hash, stashRef: stash.ref, title, path: files[0].path, diff: files[0].diff })
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      setExpanded((prev) => (prev[stash.hash] ? { ...prev, [stash.hash]: { loading: false, files: [], error } } : prev))
    }
  }

  function selectStashedFile(stash: StashEntry, file: { path: string; diff: string }): void {
    const { title } = parseStashMessage(stash.message)
    const payload = { stashHash: stash.hash, stashRef: stash.ref, title, path: file.path, diff: file.diff }
    if (embedded) setSelectedStashDiff(payload)
    else setLocalDiff(payload)
  }

  function clearRemovedStash(hash: string): void {
    setExpanded((prev) => {
      if (!prev[hash]) return prev
      const next = { ...prev }
      delete next[hash]
      return next
    })
    if (selectedStashDiff?.stashHash === hash) setSelectedStashDiff(null)
    if (localDiff?.stashHash === hash) setLocalDiff(null)
  }

  async function handlePush(): Promise<void> {
    if (!hasChanges || isBusy) return
    if (await pushStash(message.trim())) setMessage('')
  }

  async function askAiAboutStash(topic = t.aiTopic): Promise<void> {
    if (!aiReady || isAiBusy) return
    await askAsTeacher(topic)
  }

  function openStashMenu(e: React.MouseEvent, stash: StashEntry): void {
    e.preventDefault()
    e.stopPropagation()
    setMenu({
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 224)),
      y: Math.max(8, Math.min(e.clientY, window.innerHeight - 180)),
      stash
    })
  }

  const listPane = (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-obsidian-panel">
      {/* Compact IDEA Shelf-style toolbar: 1 slim row for quick stash + collapse all + help */}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void handlePush()
        }}
        className="flex h-[36px] shrink-0 items-center gap-1 border-b border-default-border px-2"
      >
        <input
          type="text"
          placeholder={hasChanges ? t.messagePlaceholder : t.noChanges}
          aria-label={t.messageLabel}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          disabled={!hasChanges || isBusy}
          className="field h-[26px] min-w-0 flex-1 px-2 py-0 text-caption"
        />
        <button
          type="submit"
          disabled={!hasChanges || isBusy}
          title={t.stashChanges}
          aria-label={t.stashChanges}
          className="btn-ghost size-[26px] shrink-0 px-0 text-primary-text disabled:text-tertiary-text"
        >
          <Archive size={14} aria-hidden />
        </button>
        {expandedCount > 0 && (
          <button
            type="button"
            onClick={() => setExpanded({})}
            title={t.collapseAll}
            aria-label={t.collapseAll}
            className="btn-ghost size-[26px] shrink-0 px-0"
          >
            <ChevronsDownUp size={13} aria-hidden />
          </button>
        )}
        <button
          type="button"
          onClick={() => void askAiAboutStash()}
          disabled={!aiReady || isAiBusy}
          title={aiReady ? t.askAiTitle : t.aiNotConfigured}
          aria-label={t.askAiAria}
          className="btn-ghost size-[26px] shrink-0 px-0"
        >
          <CircleHelp size={14} aria-hidden />
        </button>
      </form>

      {/* High-density expandable Shelf tree */}
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1">
        {stashes.length === 0 ? (
          <EmptyState icon={Archive} title={t.empty} className="py-10" />
        ) : (
          <ul className="flex flex-col gap-0.5">
            {stashes.map((stash) => {
              const state = expanded[stash.hash]
              const isOpen = Boolean(state)
              const { title, branch } = parseStashMessage(stash.message)
              const timeStr = formatStashTime(stash.date)
              const metaParts = [
                state && !state.loading ? t.filesCount(state.files.length) : branch ?? stash.ref,
                timeStr
              ].filter(Boolean)

              return (
                <li key={stash.hash} className="flex flex-col">
                  <div className="group/stash flex h-[28px] items-center gap-1 rounded-[5px] px-1 transition-colors hover:bg-hover-overlay">
                    <button
                      type="button"
                      onClick={() => void toggleExpand(stash)}
                      onContextMenu={(e) => openStashMenu(e, stash)}
                      aria-expanded={isOpen}
                      title={`${stash.ref} · ${stash.message}${timeStr ? ` · ${timeStr}` : ''}`}
                      className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
                    >
                      <ChevronRight
                        size={13}
                        className={`shrink-0 text-tertiary-text transition-transform duration-150 ${isOpen ? 'rotate-90' : ''}`}
                        aria-hidden
                      />
                      <span className="min-w-0 shrink truncate text-[12.5px] font-medium text-primary-text">
                        {title}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[11px] tabular-nums text-tertiary-text">
                        {metaParts.join(', ')}
                      </span>
                    </button>

                    <span className="flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within/stash:opacity-100 group-hover/stash:opacity-100">
                      <button
                        type="button"
                        onClick={() => void applyStash(stash.ref, stash.hash)}
                        disabled={isBusy}
                        title={t.applyTitle}
                        aria-label={t.applyTitle}
                        className="flex size-[22px] items-center justify-center rounded-sm text-tertiary-text hover:bg-active-overlay hover:text-primary-text disabled:opacity-40"
                      >
                        <ArrowDownToLine size={13} aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => setPopTarget(stash)}
                        disabled={isBusy}
                        title={t.popTitle}
                        aria-label={t.popAria(stash.ref)}
                        className="flex size-[22px] items-center justify-center rounded-sm text-tertiary-text hover:bg-active-overlay hover:text-primary-text disabled:opacity-40"
                      >
                        <PackageOpen size={13} aria-hidden />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDropTarget(stash)}
                        disabled={isBusy}
                        title={t.drop}
                        aria-label={t.dropAria(stash.ref)}
                        className="flex size-[22px] items-center justify-center rounded-sm text-tertiary-text hover:bg-danger-red-soft hover:text-danger-red disabled:opacity-40"
                      >
                        <Trash2 size={13} aria-hidden />
                      </button>
                    </span>
                  </div>

                  {state && (
                    <div className="nl-tree-group mb-1">
                      <span className="nl-tree-guide" style={{ left: 10 }} aria-hidden />
                      {state.loading ? (
                        <p className="flex items-center gap-1.5 py-1 pl-6 text-caption text-tertiary-text">
                          <Loader2 size={12} className="animate-spin" aria-hidden /> {t.loadingContent}
                        </p>
                      ) : state.error ? (
                        <p className="py-1 pl-6 text-caption text-danger-red">{state.error}</p>
                      ) : state.files.length === 0 ? (
                        <p className="py-1 pl-6 text-caption text-tertiary-text">{t.noTextDiff}</p>
                      ) : (
                        <ul className="flex flex-col">
                          {state.files.map((file) => {
                            const { name, dir } = splitFilePath(file.path)
                            const selected = activeDiff?.stashHash === stash.hash && activeDiff.path === file.path
                            return (
                              <li key={file.path}>
                                <button
                                  type="button"
                                  onClick={() => selectStashedFile(stash, file)}
                                  title={file.path}
                                  className={`flex h-[25px] w-full items-center gap-1.5 rounded-[4px] pr-2 pl-6 text-left transition-colors ${
                                    selected
                                      ? 'bg-selection text-primary-text'
                                      : 'text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
                                  }`}
                                >
                                  {CODE_EXT.test(file.path) ? (
                                    <FileCode2 size={13} className="shrink-0 text-tertiary-text" aria-hidden />
                                  ) : (
                                    <FileText size={13} className="shrink-0 text-tertiary-text" aria-hidden />
                                  )}
                                  <span className="max-w-full shrink-0 truncate text-[12px] text-primary-text">{name}</span>
                                  {dir && <span className="min-w-0 truncate text-[11px] text-tertiary-text">{dir}</span>}
                                </button>
                              </li>
                            )
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {menu &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{ left: menu.x, top: menu.y }}
            className="fixed z-50 min-w-[208px] rounded-md border border-default-border bg-coal-raised p-1 shadow-floating"
          >
            <button
              type="button"
              role="menuitem"
              disabled={isBusy}
              className="wb-history-menu-item"
              onClick={() => {
                const target = menu.stash
                setMenu(null)
                void applyStash(target.ref, target.hash)
              }}
            >
              <ArrowDownToLine size={13} aria-hidden />
              <span>{t.apply}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={isBusy}
              className="wb-history-menu-item"
              onClick={() => {
                const target = menu.stash
                setMenu(null)
                setPopTarget(target)
              }}
            >
              <PackageOpen size={13} aria-hidden />
              <span>{t.pop}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              disabled={!aiReady || isAiBusy}
              className="wb-history-menu-item"
              onClick={() => {
                const target = menu.stash
                setMenu(null)
                void askAiAboutStash(t.aiTopicStash(target.ref, target.message))
              }}
            >
              <Bot size={13} aria-hidden />
              <span>{t.askAiStashTitle}</span>
            </button>
            <hr className="my-1 h-px border-0 bg-default-border" />
            <button
              type="button"
              role="menuitem"
              disabled={isBusy}
              className="wb-history-menu-item text-danger-red hover:bg-danger-red-soft"
              onClick={() => {
                const target = menu.stash
                setMenu(null)
                setDropTarget(target)
              }}
            >
              <Trash2 size={13} aria-hidden />
              <span>{t.drop}</span>
            </button>
          </div>,
          document.body
        )}

      <ConfirmDialog
        open={popTarget !== null}
        title={t.popDialogTitle}
        message={popTarget ? t.popDialogMessage(popTarget.ref) : ''}
        confirmLabel={t.pop}
        danger
        onCancel={() => setPopTarget(null)}
        onConfirm={() => {
          const target = popTarget
          setPopTarget(null)
          if (target) {
            clearRemovedStash(target.hash)
            void popStash(target.ref, target.hash)
          }
        }}
      />
      <ConfirmDialog
        open={dropTarget !== null}
        title={t.dropDialogTitle}
        message={dropTarget ? t.dropDialogMessage(dropTarget.ref) : ''}
        confirmLabel={t.drop}
        danger
        onCancel={() => setDropTarget(null)}
        onConfirm={() => {
          const target = dropTarget
          setDropTarget(null)
          if (target) {
            clearRemovedStash(target.hash)
            void dropStash(target.ref, target.hash)
          }
        }}
      />
    </div>
  )

  if (embedded) return listPane

  // Standard full-page layout: compact Shelf tree on left + full-height Diff viewer on right.
  return (
    <div className="flex h-full min-h-0 overflow-hidden bg-midnight-base">
      <div className="flex h-full w-[320px] shrink-0 flex-col border-r border-default-border">
        {listPane}
      </div>
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {localDiff ? (
          <>
            <header className="flex h-[36px] shrink-0 items-center gap-2 border-b border-default-border bg-obsidian-panel px-3">
              <span className="rounded-pill bg-command-blue-soft px-2 py-px font-mono text-meta font-medium text-command-blue">
                {localDiff.stashRef}
              </span>
              <span className="min-w-0 flex-1 truncate text-caption font-medium text-primary-text" title={localDiff.path}>
                {localDiff.path}
              </span>
              <span className="hidden max-w-[260px] truncate text-meta text-tertiary-text lg:inline" title={localDiff.title}>
                {localDiff.title}
              </span>
            </header>
            <div className="min-h-0 flex-1 overflow-auto">
              <DiffViewer diffText={localDiff.diff} />
            </div>
          </>
        ) : (
          <EmptyState icon={Archive} title={t.selectFileHint} className="m-auto py-10" />
        )}
      </div>
    </div>
  )
}

export default StashesView
