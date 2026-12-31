import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'motion/react'
import {
  AlertTriangle,
  ArrowRight,
  Check,
  ChevronDown,
  ChevronRight,
  Cloud,
  GitBranch,
  Loader2,
  UploadCloud,
  X
} from 'lucide-react'
import { isTopOverlay, useFocusTrap } from '../lib/useFocusTrap'
import { useRepoStore } from '../store/repoStore'
import DiffViewer from './DiffViewer'
import { basename } from '../lib/path'
import { commitTimestamp } from '../lib/commitTimestamp'
import { useLocale, useT } from '../lib/i18n'
import type { CommitFile, CommitFileStat, CommitSummary } from '../../../shared/git'

const MOD_KEY = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform) ? '⌘' : 'Ctrl'
const COMMIT_PREVIEW_LIMIT = 50
const PRIMARY_BRANCHES = new Set(['main', 'master'])

interface CachedCommitFiles {
  files: CommitFile[]
  stats: Map<string, CommitFileStat>
  additions: number
  deletions: number
}

function splitPath(path: string): { name: string; dir: string } {
  const slash = path.lastIndexOf('/')
  return slash < 0 ? { name: path, dir: '' } : { name: path.slice(slash + 1), dir: path.slice(0, slash) }
}

function cleanRemoteLabel(url: string | null): string | null {
  if (!url) return null
  return url
    .replace(/^https?:\/\/(?:[^@]+@)?/, '')
    .replace(/^git@([^:]+):/, '$1/')
    .replace(/\.git$/, '')
}

// 弹窗收起和胶囊跟随共用视口坐标。助手隐藏时留出顶部工具栏，靠边时保证长分支名仍在窗口内。
function pushCenter(pill: HTMLDivElement | null) {
  const orb = document.querySelector('.edge-orb:not([data-hidden])')?.getBoundingClientRect()
  if (!orb?.width) return { x: window.innerWidth / 2, y: Math.max(76, window.innerHeight * 0.2) }
  const margin = (pill?.offsetWidth ?? 0) / 2 + 12
  const gap = (pill?.offsetHeight ?? 36) / 2 + 10
  return {
    x: Math.max(margin, Math.min(window.innerWidth - margin, orb.left + orb.width / 2)),
    y: orb.top >= gap * 2 ? orb.top - gap : orb.bottom + gap
  }
}

// 胶囊在仓库页面之外渲染，切换工作区时仍显示发起推送时的目标。
function PushReviewSheet(): JSX.Element | null {
  const pushPreview = useRepoStore((s) => s.pushPreview)
  const closePushPreview = useRepoStore((s) => s.closePushPreview)
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const status = useRepoStore((s) => s.status)
  const remoteBranches = useRepoStore((s) => s.remoteBranches)
  const activity = useRepoStore((s) => s.pushActivity)
  const pushBranch = useRepoStore((s) => s.pushBranch)
  const repoError = useRepoStore((s) => s.error)

  const t = useT().topBar.pushSheet
  const common = useT().common
  const days = useT().inbox.buckets
  const locale = useLocale()
  const calendar = useMemo(
    () => new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit' }),
    [locale]
  )

  const [commits, setCommits] = useState<CommitSummary[]>([])
  const [total, setTotal] = useState(0)
  const [loadingCommits, setLoadingCommits] = useState(false)
  const [selectedHash, setSelectedHash] = useState<string | null>(null)
  const [fileError, setFileError] = useState<{ hash: string; message: string } | null>(null)
  const [fileCache, setFileCache] = useState<Record<string, CachedCommitFiles>>({})
  const [expandedFile, setExpandedFile] = useState<{ path: string; diff: string; loading: boolean } | null>(null)
  const [remoteUrl, setRemoteUrl] = useState<string | null>(null)
  const [localError, setLocalError] = useState<string | null>(null)
  const [nowRef] = useState(() => new Date())

  const openKey = pushPreview ? `${currentRepoPath ?? ''}:${pushPreview.branch}:${pushPreview.mode}` : null
  const [shownKey, setShownKey] = useState<string | null>(null)
  if (shownKey !== openKey) {
    setShownKey(openKey)
    setCommits([])
    setTotal(0)
    setLoadingCommits(Boolean(openKey))
    setSelectedHash(null)
    setFileCache({})
    setFileError(null)
    setExpandedFile(null)
    setLocalError(null)
  }

  const dismiss = useCallback(() => {
    if (useRepoStore.getState().pushActivity === activity) useRepoStore.setState({ pushActivity: null })
  }, [activity])
  useEffect(() => {
    if (activity?.phase !== 'done') return
    const timer = window.setTimeout(dismiss, 1800)
    return () => window.clearTimeout(timer)
  }, [activity, dismiss])

  const branch = pushPreview?.branch ?? ''
  const mode = pushPreview?.mode ?? 'push'
  const upstreamRef = useMemo(() => {
    if (!pushPreview) return null
    if (status?.branch === pushPreview.branch && status.upstream) return status.upstream
    const expected = `origin/${pushPreview.branch}`
    return remoteBranches.includes(expected) ? expected : null
  }, [pushPreview, status, remoteBranches])

  const targetLabel = upstreamRef ?? `origin/${branch}`
  const isNewRemote = !upstreamRef
  const isPrimaryBranch = PRIMARY_BRANCHES.has(branch)
  const behindCount = status?.branch === branch ? (status.behind ?? 0) : 0

  // Load outgoing commits + origin URL when opened.
  useEffect(() => {
    if (!pushPreview || !currentRepoPath) return
    let alive = true
    Promise.all([
      window.api.git.commitRange(currentRepoPath, pushPreview.branch, upstreamRef, COMMIT_PREVIEW_LIMIT),
      window.api.git.remoteUrl(currentRepoPath, 'origin', false).catch(() => null)
    ])
      .then(([range, url]) => {
        if (!alive) return
        setCommits(range.commits)
        setTotal(range.total)
        setSelectedHash(range.commits[0]?.hash ?? null)
        setRemoteUrl(url)
        setLoadingCommits(false)
      })
      .catch((err) => {
        if (!alive) return
        setLocalError(err instanceof Error ? err.message : String(err))
        setLoadingCommits(false)
      })
    return () => {
      alive = false
    }
  }, [pushPreview, currentRepoPath, upstreamRef])

  // Load changed files & +/- line stats for the selected commit (cached per hash).
  useEffect(() => {
    if (!pushPreview || !currentRepoPath || !selectedHash || fileCache[selectedHash] || fileError?.hash === selectedHash) return
    let alive = true
    Promise.all([
      window.api.git.commitFiles(selectedHash, currentRepoPath),
      window.api.git.commitFileStats(currentRepoPath, selectedHash).catch(() => [] as CommitFileStat[])
    ])
      .then(([files, statList]) => {
        if (!alive) return
        const stats = new Map<string, CommitFileStat>()
        let additions = 0
        let deletions = 0
        for (const s of statList) {
          stats.set(s.path, s)
          additions += s.additions
          deletions += s.deletions
        }
        setFileCache((prev) => ({ ...prev, [selectedHash]: { files, stats, additions, deletions } }))
      })
      .catch((err) => {
        // 失败不能缓存为空列表，清除错误后由同一个 effect 重试。
        if (alive) setFileError({ hash: selectedHash, message: err instanceof Error ? err.message : String(err) })
      })
    return () => {
      alive = false
    }
  }, [pushPreview, currentRepoPath, selectedHash, fileCache, fileError])

  const selectedCommit = commits.find((c) => c.hash === selectedHash) ?? null
  const selectedDetails = selectedHash ? fileCache[selectedHash] : undefined
  const canLaunch = !loadingCommits && (total > 0 || isNewRemote)
  const handleLaunch = useCallback(() => {
    if (pushPreview && canLaunch) void pushBranch(pushPreview.branch, targetLabel)
  }, [pushPreview, canLaunch, pushBranch, targetLabel])

  const panel = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!activity) return
    // 拖动和回弹都通过 transform 完成，尺寸监听捕获不到。只在胶囊存在时更新位置，不触发 React 重绘。
    let frame: number
    const follow = () => {
      const el = pill.current
      if (!el) return
      const { x, y } = pushCenter(el)
      el.style.translate = `calc(${x}px - 50%) calc(${y}px - 50%)`
      frame = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [activity])
  const closeButton = useRef<HTMLButtonElement>(null)
  useFocusTrap(panel, Boolean(pushPreview), { onEscape: closePushPreview, initialFocusRef: closeButton })

  useEffect(() => {
    if (!pushPreview) return
    function onKeyDown(e: KeyboardEvent): void {
      if (e.defaultPrevented || e.isComposing || !isTopOverlay(panel.current)) return
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault()
        handleLaunch()
      } else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && commits.length > 1) {
        e.preventDefault()
        const idx = commits.findIndex((c) => c.hash === selectedHash)
        const next = e.key === 'ArrowDown'
          ? (idx < 0 ? 0 : Math.min(commits.length - 1, idx + 1))
          : (idx <= 0 ? 0 : idx - 1)
        const target = commits[next]
        if (target && target.hash !== selectedHash) {
          setSelectedHash(target.hash)
          setExpandedFile(null)
        }
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [pushPreview, handleLaunch, commits, selectedHash])

  function toggleInlineDiff(path: string): void {
    if (!selectedHash || !currentRepoPath) return
    if (expandedFile?.path === path) {
      setExpandedFile(null)
      return
    }
    setExpandedFile({ path, diff: '', loading: true })
    window.api.git
      .commitDiff(selectedHash, path, currentRepoPath)
      .then((diff) => {
        setExpandedFile((cur) => (cur?.path === path ? { path, diff, loading: false } : cur))
      })
      .catch(() => {
        setExpandedFile((cur) => (cur?.path === path ? { path, diff: '', loading: false } : cur))
      })
  }

  const heading = mode === 'publish' ? t.publishTitle : mode === 'sync' ? t.syncTitle : t.title
  const confirmLabel = mode === 'publish' ? t.confirmPublish(branch) : mode === 'sync' ? t.confirmSync(total) : t.confirmPush(total)
  const displayError = localError ?? repoError
  const remoteHostLabel = cleanRemoteLabel(remoteUrl)

  return createPortal(
    <>
    {/* 退出动画期间立即释放焦点与鼠标，避免遮罩继续拦截工作区。 */}
    <div inert={!pushPreview}>
    <AnimatePresence propagate custom={Boolean(activity)}>
      {pushPreview && (
        <m.div
          key="push-sheet-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit="fade"
          variants={{ fade: (launch: boolean) => ({
            opacity: 0, transition: { duration: launch ? 0.26 : 0.16, ease: 'easeOut' }
          }) }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-modal-scrim/80 px-4 pt-6 pb-[min(7vh,56px)] backdrop-blur-[3px]"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) closePushPreview()
          }}
        >
          <m.div
            key="push-sheet-dialog"
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={heading}
            initial={{ opacity: 0, y: -14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit="leave"
            variants={{
              leave: (launch: boolean) => {
                if (!launch) return { opacity: 0, y: -10, scale: 0.985 }
                const { x, y } = pushCenter(pill.current)
                const dialog = panel.current!
                return {
                  x: x - dialog.offsetLeft - dialog.offsetWidth / 2,
                  y: y - dialog.offsetTop - dialog.offsetHeight / 2,
                  scaleX: (pill.current?.offsetWidth ?? 240) / dialog.offsetWidth,
                  scaleY: 36 / dialog.offsetHeight, borderRadius: 40,
                  transition: { duration: 0.24, ease: [0.32, 0, 0.2, 1] }
                }
              }
            }}
            transition={{ type: 'spring', stiffness: 460, damping: 34, mass: 0.75 }}
            className="push-sheet flex h-[min(80vh,640px)] w-full max-w-[780px] flex-col overflow-hidden rounded-[14px] border border-default-border bg-obsidian-panel shadow-floating"
          >
        {/* Header: Title + Visual Route Trajectory (Local -> Remote) */}
        <header className="shrink-0 border-b border-default-border bg-coal-raised/45 px-5 pt-4 pb-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-2">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-[7px] border border-command-blue/35 bg-command-blue-soft text-command-blue">
                <UploadCloud size={13} aria-hidden />
              </span>
              <h2 className="truncate text-[13.5px] font-semibold tracking-[-0.01em] text-primary-text">
                {heading}
              </h2>
              {remoteHostLabel && (
                <span className="hidden truncate font-mono text-[11px] text-tertiary-text sm:inline">
                  · {remoteHostLabel}
                </span>
              )}
            </div>
            <button
              type="button"
              ref={closeButton}
              onClick={closePushPreview}
              aria-label={common.close}
              className="btn-ghost size-7 shrink-0 px-0 disabled:opacity-35"
            >
              <X size={14} aria-hidden />
            </button>
          </div>

          {/* Trajectory Strip: Local branch ---> [N commits] ---> origin/branch */}
          <div className="mt-3 flex items-center gap-2.5">
            <span className="inline-flex h-7 max-w-[38%] shrink-0 items-center gap-1.5 rounded-[7px] border border-default-border bg-obsidian-panel px-2.5 text-[12px] font-medium text-primary-text">
              <GitBranch size={12} className="shrink-0 text-warning-amber" aria-hidden />
              <span className="truncate font-mono">{branch}</span>
            </span>

            <div className="push-track relative flex h-6 min-w-0 flex-1 items-center justify-center overflow-hidden">
              <span className="push-track-line" aria-hidden />
              <span className="relative z-10 inline-flex items-center gap-1.5 rounded-pill border border-warning-amber/35 bg-obsidian-panel px-2.5 py-0.5 text-[11px] font-medium tabular-nums text-warning-amber">
                <ArrowRight size={10} aria-hidden />
                {loadingCommits ? t.loadingCommits : t.commitsReady(total)}
              </span>
            </div>

            <span className="inline-flex h-7 max-w-[40%] shrink-0 items-center gap-1.5 rounded-[7px] border border-default-border bg-obsidian-panel px-2.5 text-[12px] font-medium text-primary-text">
              <Cloud size={12} className="shrink-0 text-command-blue" aria-hidden />
              <span className="truncate font-mono">{targetLabel}</span>
              {isNewRemote && (
                <span className="rounded-pill bg-command-blue-soft px-1.5 py-px text-[10px] font-semibold text-command-blue">
                  {t.newRemoteBadge}
                </span>
              )}
            </span>
          </div>
        </header>

        {/* Body: Two-Column Preflight Manifest */}
        <div className="flex min-h-0 flex-1 overflow-hidden">
          {loadingCommits ? (
            <div className="flex flex-1 items-center justify-center gap-2 text-caption text-tertiary-text">
              <Loader2 size={14} className="animate-spin" aria-hidden />
              <span>{t.loadingCommits}</span>
            </div>
          ) : commits.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-10 text-center">
              <span className={`flex size-9 items-center justify-center rounded-full border border-default-border bg-coal-raised ${isNewRemote ? 'text-command-blue' : 'text-success-green'}`}>
                {isNewRemote ? <UploadCloud size={16} aria-hidden /> : <Check size={16} aria-hidden />}
              </span>
              <p className="max-w-sm text-caption text-secondary-text">
                {isNewRemote ? t.confirmPublish(branch) : t.nothingToPush}
              </p>
            </div>
          ) : (
            <>
              {/* Left: Outgoing Commits Timeline */}
              <div className="flex w-[300px] shrink-0 flex-col overflow-y-auto border-r border-default-border bg-obsidian-panel/60 p-2">
                <ul className="relative flex flex-col gap-0.5">
                  {commits.map((commit, index) => {
                    const selected = commit.hash === selectedHash
                    const isLast = index === commits.length - 1
                    return (
                      <li key={commit.hash} className="relative">
                        {/* One rail segment per row, stacked through the 2px gap: first row starts at the
                            dot's center, middle rows run edge to edge, last row ends at its dot's center. */}
                        {commits.length > 1 && (index > 0 || !isLast) && (
                          <span
                            aria-hidden
                            className={`pointer-events-none absolute left-3 w-[1.5px] transition-colors duration-300 bg-warning-amber/45 ${
                              index === 0
                                ? 'top-[15.5px] -bottom-0.5'
                                : isLast
                                  ? 'top-0 h-[15.5px]'
                                  : 'top-0 -bottom-0.5'
                            }`}
                          />
                        )}
                        <button
                          type="button"
                          aria-label={commit.shortHash + ' · ' + commit.summary}
                          onClick={() => {
                            setSelectedHash(commit.hash)
                            setExpandedFile(null)
                          }}
                          className={`flex w-full items-start gap-2.5 rounded-[7px] px-2 py-1.5 text-left transition-colors ${
                            selected ? 'bg-selection text-primary-text' : 'hover:bg-hover-overlay'
                          }`}
                        >
                          <span className="relative z-10 mt-[5px] flex size-[9px] shrink-0 items-center justify-center">
                            <span className="size-[9px] rounded-full border-[1.75px] border-warning-amber bg-obsidian-panel" />
                          </span>
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <span className="truncate text-[12px] font-medium leading-[17px] text-primary-text" title={commit.summary}>
                              {commit.summary}
                            </span>
                            <span className="flex items-center gap-1.5 text-[11px] tabular-nums text-tertiary-text">
                              <span className="font-mono">{commit.shortHash}</span>
                              <span>·</span>
                              <span className="truncate">{commit.authorName}</span>
                              <span className="ml-auto shrink-0">{commitTimestamp(commit.date, nowRef, days, calendar)}</span>
                            </span>
                          </span>
                        </button>
                      </li>
                    )
                  })}
                </ul>
                {total > commits.length && (
                  <p className="px-3 pt-2 text-[11px] text-tertiary-text">{t.moreCommits(total - commits.length)}</p>
                )}
              </div>

              {/* Right: Selected Commit Details & Files */}
              <div className="flex min-w-0 flex-1 flex-col overflow-y-auto bg-midnight-base/55 p-3.5">
                {selectedCommit ? (
                  <>
                    <div className="mb-3 border-b border-default-border pb-2.5">
                      <h3 className="text-[12.5px] font-semibold leading-snug text-primary-text [overflow-wrap:anywhere]">
                        {selectedCommit.summary}
                      </h3>
                      {selectedCommit.body && (
                        <p className="mt-1.5 whitespace-pre-wrap text-[11.5px] leading-relaxed text-secondary-text">
                          {selectedCommit.body}
                        </p>
                      )}
                      <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] tabular-nums text-tertiary-text">
                        <span className="font-mono">{selectedCommit.shortHash}</span>
                        {selectedDetails && (
                          <>
                            <span>·</span>
                            <span>{t.filesCount(selectedDetails.files.length)}</span>
                            {(selectedDetails.additions > 0 || selectedDetails.deletions > 0) && (
                              <span className="font-mono">
                                <span className="text-diff-add-ink">+{selectedDetails.additions}</span>{' '}
                                <span className="text-danger-red">−{selectedDetails.deletions}</span>
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    </div>

                    {fileError && fileError.hash === selectedHash ? (
                      <div role="alert" className="flex items-center gap-2 text-caption text-danger-red">
                        <span className="break-all">{fileError.message}</span>
                        <button type="button" className="btn-ghost shrink-0" onClick={() => setFileError(null)}>
                          {common.retry}
                        </button>
                      </div>
                    ) : !selectedDetails ? (
                      <p className="flex items-center gap-1.5 text-caption text-tertiary-text">
                        <Loader2 size={12} className="animate-spin" aria-hidden />
                        {t.loadingFiles}
                      </p>
                    ) : selectedDetails.files.length === 0 ? (
                      <p className="text-caption text-tertiary-text">{t.noFiles}</p>
                    ) : (
                      <ul className="flex flex-col gap-0.5">
                        {selectedDetails.files.map((file) => {
                          const stat = selectedDetails.stats.get(file.path)
                          const { name, dir } = splitPath(file.path)
                          const isOpen = expandedFile?.path === file.path
                          return (
                            <li key={file.path} className="flex flex-col">
                              <button
                                type="button"
                                onClick={() => toggleInlineDiff(file.path)}
                                aria-expanded={isOpen}
                                title={file.path}
                                className={`flex h-[26px] w-full items-center gap-1.5 rounded-[5px] px-1.5 text-left transition-colors ${
                                  isOpen ? 'bg-active-overlay text-primary-text' : 'hover:bg-hover-overlay'
                                }`}
                              >
                                {isOpen ? (
                                  <ChevronDown size={12} className="shrink-0 text-tertiary-text" aria-hidden />
                                ) : (
                                  <ChevronRight size={12} className="shrink-0 text-tertiary-text" aria-hidden />
                                )}
                                <span className={`file-status is-${file.status[0] ?? 'M'} shrink-0`}>{file.status}</span>
                                <span className="max-w-full shrink-0 truncate text-[12px] text-primary-text">{name}</span>
                                {dir && <span className="min-w-0 flex-1 truncate text-[11px] text-tertiary-text">{dir}</span>}
                                {stat && !stat.binary && (
                                  <span className="ml-auto shrink-0 font-mono text-[11px] tabular-nums">
                                    {stat.additions > 0 && <span className="text-diff-add-ink">+{stat.additions}</span>}
                                    {stat.additions > 0 && stat.deletions > 0 && ' '}
                                    {stat.deletions > 0 && <span className="text-danger-red">−{stat.deletions}</span>}
                                  </span>
                                )}
                              </button>
                              {isOpen && (
                                <div className="my-1 max-h-[200px] overflow-auto rounded-md border border-default-border bg-obsidian-panel">
                                  {expandedFile.loading ? (
                                    <p className="flex items-center gap-1.5 p-2.5 text-caption text-tertiary-text">
                                      <Loader2 size={12} className="animate-spin" aria-hidden /> {t.loadingFiles}
                                    </p>
                                  ) : (
                                    <DiffViewer filePath={expandedFile.path} diffText={expandedFile.diff} />
                                  )}
                                </div>
                              )}
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </>
                ) : (
                  <p className="m-auto text-caption text-tertiary-text">{t.selectCommitHint}</p>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer: Situational awareness + Ceremonial Launch Action */}
        <footer className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-default-border bg-coal-raised/35 px-4 py-2.5">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-[11.5px]">
            {displayError ? (
              <span className="flex min-w-0 items-center gap-1.5 text-danger-red" role="alert">
                <AlertTriangle size={13} className="shrink-0" aria-hidden />
                <span className="truncate" title={displayError}>{displayError}</span>
              </span>
            ) : isPrimaryBranch ? (
              <span className="flex min-w-0 items-center gap-1.5 text-warning-amber">
                <AlertTriangle size={13} className="shrink-0" aria-hidden />
                <span className="truncate">{t.mainBranchNote}</span>
              </span>
            ) : behindCount > 0 ? (
              <span className="truncate text-secondary-text">{t.divergedNote(behindCount)}</span>
            ) : (
              <span className="truncate text-tertiary-text">{MOD_KEY}+Enter</span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={closePushPreview}
              className="btn-secondary h-[30px] px-3 text-[12px]"
            >
              {common.cancel}
            </button>
            <button
              type="button"
              onClick={() => void handleLaunch()}
              disabled={!canLaunch}
              className="push-launch-btn btn-primary rounded-[7px] px-3.5 text-[12px] disabled:opacity-45"
            >
              <UploadCloud size={13} aria-hidden />
              <span>{confirmLabel}</span>
            </button>
          </div>
        </footer>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>
    </div>
    <AnimatePresence propagate>
      {activity && (
        <m.div key="push-progress" ref={pill} className="pointer-events-none fixed left-0 top-0 z-40 flex w-max"
          initial={{ opacity: 0, y: -10, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 5 }} transition={{ duration: 0.16, ease: 'easeOut' }}>
          <div role={activity.phase === 'failed' ? 'alert' : 'status'} aria-atomic="true"
            className="relative flex h-9 max-w-[min(80vw,480px)] items-center gap-2 overflow-hidden rounded-pill border border-default-border bg-obsidian-panel px-3.5 text-caption font-medium text-primary-text shadow-floating">
            {activity.phase === 'pushing' ? <Loader2 size={14} className="shrink-0 animate-spin text-command-blue" aria-hidden />
              : activity.phase === 'done' ? <Check size={14} className="shrink-0 text-success-green" aria-hidden />
              : <AlertTriangle size={14} className="shrink-0 text-danger-red" aria-hidden />}
            <span className={activity.error ? 'pointer-events-auto truncate' : 'truncate'} title={activity.error}>
              {activity.repoPath !== currentRepoPath && `${basename(activity.repoPath)} · `}
              {activity.phase === 'pushing' ? t.pushingTo(activity.target)
                : activity.phase === 'done' ? t.pushedTo(activity.target) : `${activity.target} · ${activity.error}`}
            </span>
            {activity.phase === 'pushing' && <span className="push-track-beam" aria-hidden />}
            {activity.phase === 'failed' && (
              <button type="button" className="btn-ghost pointer-events-auto size-6 shrink-0 px-0" title={common.close}
                aria-label={common.close} onClick={dismiss}><X size={13} aria-hidden /></button>
            )}
          </div>
        </m.div>
      )}
    </AnimatePresence>
    </>,
    document.body
  )
}

export default PushReviewSheet
