import { useDiffFileContents } from '../lib/useDiffFileContents'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Archive,
  ArrowDownToLine,
  Bot,
  ChevronRight,
  ChevronsDownUp,
  CircleHelp,
  PackageOpen,
  Trash2
} from 'lucide-react'
import { splitStatus, useRepoStore } from '../store/repoStore'
import { isAiConfigured, useAiStore } from '../store/aiStore'
import { useWorkbenchLayoutStore } from '../store/workbenchLayoutStore'
import ConfirmDialog from '../components/ConfirmDialog'
import DiffViewer from '../components/DiffViewer'
import FileTypeIcon from '../components/FileTypeIcon'
import EmptyState from '../components/EmptyState'
import { splitPatchByFile } from '../../../shared/patch'
import type { StashEntry } from '../../../shared/git'
import { useT } from '../lib/i18n'

interface CachedStashPatch {
  files: { path: string; diff: string }[]
  error: string | null
}

const PREFETCH_LIMIT = 15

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
  // Stash commits are immutable: cache file diffs by hash separately from open/closed state
  // so collapsing and re-expanding never flickers "Loading..." or mutates file counts.
  const [patchCache, setPatchCache] = useState<Record<string, CachedStashPatch>>({})
  // stash 序号会随新增或删除而变化，只保存稳定的哈希和路径，从当前补丁重建详情。
  const [saved] = useState(() => currentRepoPath ? useRepoStore.getState().repoViewContext[currentRepoPath]?.stashes : undefined)
  const [openHashes, setOpenHashes] = useState<ReadonlySet<string>>(() => new Set(saved?.openHashes))
  const [selectedHash, setSelectedHash] = useState(saved?.selectedHash ?? null)
  const [fileSelection, setFileSelection] = useState(saved?.file ?? null)
  const source = stashes.find((stash) => stash.hash === fileSelection?.stashHash)
  const filePatch = source && patchCache[source.hash]?.files.find((file) => file.path === fileSelection?.path)
  const localDiff = source && filePatch
    ? { ...filePatch, stashHash: source.hash, stashRef: source.ref, title: parseStashMessage(source.message).title }
    : null
  useEffect(() => {
    if (!currentRepoPath) return
    useRepoStore.getState().saveViewContext(currentRepoPath, {
      stashes: { openHashes: [...openHashes], selectedHash, file: fileSelection }
    })
  }, [currentRepoPath, openHashes, selectedHash, fileSelection])
  const [menu, setMenu] = useState<{ x: number; y: number; stash: StashEntry } | null>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const inFlightRef = useRef<Set<string>>(new Set())
  const t = useT().stashes

  // Quietly prefetch stash file lists so file counts and expand transitions are instant.
  useEffect(() => {
    if (!currentRepoPath || stashes.length === 0) return
    let alive = true
    const targets = stashes.slice(0, PREFETCH_LIMIT)
    for (const stash of targets) {
      if (patchCache[stash.hash] || inFlightRef.current.has(stash.hash)) continue
      inFlightRef.current.add(stash.hash)
      window.api.git
        .stashPatch(currentRepoPath, stash.ref)
        .then((patch) => {
          if (!alive) return
          const files = splitPatchByFile(patch)
          setPatchCache((prev) => (prev[stash.hash] ? prev : { ...prev, [stash.hash]: { files, error: null } }))
        })
        .catch((err) => {
          if (!alive) return
          const error = err instanceof Error ? err.message : String(err)
          setPatchCache((prev) => (prev[stash.hash] ? prev : { ...prev, [stash.hash]: { files: [], error } }))
        })
        .finally(() => {
          inFlightRef.current.delete(stash.hash)
        })
    }
    return () => {
      alive = false
    }
  }, [currentRepoPath, stashes, patchCache])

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
  const activeStash = stashes.find((s) => s.hash === selectedHash) ?? (stashes.length === 1 ? stashes[0] : null)
  const anyOpen = stashes.some((s) => openHashes.has(s.hash))
  const activeDiff = embedded ? selectedStashDiff : localDiff
  const { contents } = useDiffFileContents(currentRepoPath, embedded ? null : localDiff?.path ?? null, 'stash', localDiff?.stashRef ?? null)

  async function ensurePatchLoaded(stash: StashEntry): Promise<CachedStashPatch | null> {
    const existing = patchCache[stash.hash]
    if (existing) return existing
    if (!currentRepoPath || inFlightRef.current.has(stash.hash)) return null
    inFlightRef.current.add(stash.hash)
    try {
      const files = splitPatchByFile(await window.api.git.stashPatch(currentRepoPath, stash.ref))
      const entry: CachedStashPatch = { files, error: null }
      setPatchCache((prev) => ({ ...prev, [stash.hash]: entry }))
      return entry
    } catch (err) {
      const entry: CachedStashPatch = { files: [], error: err instanceof Error ? err.message : String(err) }
      setPatchCache((prev) => ({ ...prev, [stash.hash]: entry }))
      return entry
    } finally {
      inFlightRef.current.delete(stash.hash)
    }
  }

  function toggleExpand(stash: StashEntry): void {
    setSelectedHash(stash.hash)
    const willOpen = !openHashes.has(stash.hash)
    setOpenHashes((prev) => {
      const next = new Set(prev)
      if (willOpen) next.add(stash.hash)
      else next.delete(stash.hash)
      return next
    })
    if (willOpen) {
      void ensurePatchLoaded(stash).then((loaded) => {
        if (!embedded && loaded && loaded.files[0] && !localDiff) {
          setFileSelection((prev) => prev ?? { stashHash: stash.hash, path: loaded.files[0].path })
        }
      })
    }
  }

  function selectStashedFile(stash: StashEntry, file: { path: string; diff: string }): void {
    setSelectedHash(stash.hash)
    const { title } = parseStashMessage(stash.message)
    const payload = { stashHash: stash.hash, stashRef: stash.ref, title, path: file.path, diff: file.diff }
    if (embedded) setSelectedStashDiff(payload)
    else setFileSelection({ stashHash: stash.hash, path: file.path })
  }

  function clearRemovedStash(hash: string): void {
    setOpenHashes((prev) => {
      if (!prev.has(hash)) return prev
      const next = new Set(prev)
      next.delete(hash)
      return next
    })
    if (selectedHash === hash) setSelectedHash(null)
    if (selectedStashDiff?.stashHash === hash) setSelectedStashDiff(null)
    if (fileSelection?.stashHash === hash) setFileSelection(null)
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
    setSelectedHash(stash.hash)
    setMenu({
      x: Math.max(8, Math.min(e.clientX, window.innerWidth - 224)),
      y: Math.max(8, Math.min(e.clientY, window.innerHeight - 180)),
      stash
    })
  }

  function renderStashSummary(stash: StashEntry): JSX.Element {
    const { title, branch } = parseStashMessage(stash.message)
    const timeStr = formatStashTime(stash.date)
    return (
      <div className="mt-3 flex items-center gap-2 rounded-[8px] border border-default-border bg-midnight-base/65 px-2.5 py-2">
        <span className="shrink-0 rounded-[5px] bg-coal-raised px-1.5 py-0.5 font-mono text-meta font-medium text-secondary-text">
          {stash.ref}
        </span>
        <span className="min-w-0 flex-1 truncate text-caption font-medium text-primary-text" title={title}>
          {title}
        </span>
        {(timeStr || branch) && (
          <span className="shrink-0 text-meta tabular-nums text-tertiary-text">
            {timeStr || branch}
          </span>
        )}
      </div>
    )
  }

  const listPane = (
    <div className="flex h-full min-h-0 flex-col overflow-hidden bg-obsidian-panel">
      {/* Fixed, spatially stable toolbar: controls stay mounted in place so nothing shifts on expand/collapse */}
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
          className="btn-ghost size-[24px] shrink-0 px-0 text-primary-text disabled:text-tertiary-text"
        >
          <Archive size={13} aria-hidden />
        </button>
        <span className="mx-0.5 h-3.5 w-px shrink-0 bg-default-border" aria-hidden />
        <button
          type="button"
          onClick={() => activeStash && void applyStash(activeStash.ref, activeStash.hash)}
          disabled={!activeStash || isBusy}
          title={t.applyTitle}
          aria-label={t.applyTitle}
          className="btn-ghost size-[24px] shrink-0 px-0"
        >
          <ArrowDownToLine size={13} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => activeStash && setPopTarget(activeStash)}
          disabled={!activeStash || isBusy}
          title={t.popTitle}
          aria-label={activeStash ? t.popAria(activeStash.ref) : t.pop}
          className="btn-ghost size-[24px] shrink-0 px-0"
        >
          <PackageOpen size={13} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => setOpenHashes(new Set())}
          disabled={!anyOpen}
          title={t.collapseAll}
          aria-label={t.collapseAll}
          className="btn-ghost size-[24px] shrink-0 px-0"
        >
          <ChevronsDownUp size={13} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => void askAiAboutStash()}
          disabled={!aiReady || isAiBusy}
          title={aiReady ? t.askAiTitle : t.aiNotConfigured}
          aria-label={t.askAiAria}
          className="btn-ghost size-[24px] shrink-0 px-0"
        >
          <CircleHelp size={13} aria-hidden />
        </button>
      </form>

      {/* Calm, high-density Shelf tree — no hover-flashing buttons; right-click for full actions */}
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 py-1">
        {stashes.length === 0 ? (
          <EmptyState icon={Archive} title={t.empty} className="py-10" />
        ) : (
          <ul className="flex flex-col gap-0.5">
            {stashes.map((stash) => {
              const cached = patchCache[stash.hash]
              const isOpen = openHashes.has(stash.hash)
              const isSelected = activeStash?.hash === stash.hash && selectedHash === stash.hash
              const { title, branch } = parseStashMessage(stash.message)
              const timeStr = formatStashTime(stash.date)
              const metaParts = [
                cached && !cached.error ? t.filesCount(cached.files.length) : branch ?? stash.ref,
                timeStr
              ].filter(Boolean)

              return (
                <li key={stash.hash} className="flex flex-col">
                  <button
                    type="button"
                    onClick={() => toggleExpand(stash)}
                    onContextMenu={(e) => openStashMenu(e, stash)}
                    aria-expanded={isOpen}
                    title={`${stash.ref} · ${stash.message}${timeStr ? ` · ${timeStr}` : ''}`}
                    className={`flex h-[28px] w-full items-center gap-1.5 rounded-[5px] px-1.5 text-left transition-colors ${
                      isSelected ? 'bg-selection text-primary-text' : 'hover:bg-hover-overlay'
                    }`}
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

                  {isOpen && (
                    <div className="nl-tree-group mb-1">
                      <span className="nl-tree-guide" style={{ left: 10 }} aria-hidden />
                      {!cached ? (
                        <p className="py-1 pl-6 text-caption text-tertiary-text">{t.loadingContent}</p>
                      ) : cached.error ? (
                        <p className="py-1 pl-6 text-caption text-danger-red">{cached.error}</p>
                      ) : cached.files.length === 0 ? (
                        <p className="py-1 pl-6 text-caption text-tertiary-text">{t.noTextDiff}</p>
                      ) : (
                        <ul className="flex flex-col">
                          {cached.files.map((file) => {
                            const { name, dir } = splitFilePath(file.path)
                            const selected = activeDiff?.stashHash === stash.hash && activeDiff.path === file.path
                            return (
                              <li key={file.path}>
                                <button
                                  type="button"
                                  onClick={() => selectStashedFile(stash, file)}
                                  onContextMenu={(e) => openStashMenu(e, stash)}
                                  title={file.path}
                                  className={`flex h-[25px] w-full items-center gap-1.5 rounded-[4px] pr-2 pl-6 text-left transition-colors ${
                                    selected
                                      ? 'bg-selection text-primary-text'
                                      : 'text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
                                  }`}
                                >
                                  <FileTypeIcon path={file.path} size={13} />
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
        icon={<PackageOpen size={15} aria-hidden />}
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
      >
        {popTarget && renderStashSummary(popTarget)}
      </ConfirmDialog>
      <ConfirmDialog
        open={dropTarget !== null}
        icon={<Trash2 size={15} aria-hidden />}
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
      >
        {dropTarget && renderStashSummary(dropTarget)}
      </ConfirmDialog>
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
              <DiffViewer diffText={localDiff.diff} repoPath={currentRepoPath} filePath={localDiff.path} {...contents} />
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
