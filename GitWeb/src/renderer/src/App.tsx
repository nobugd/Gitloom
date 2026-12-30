import WorkspaceTabBar from './components/WorkspaceTabBar'
import { AnimatePresence } from 'motion/react'
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AlertCircle, Archive, CheckCircle2, X } from 'lucide-react'
import { useRepoStore, type ViewName } from './store/repoStore'
import { usePullRequestStore } from './store/pullRequestStore'
import { destination, refreshProject, useProjectHosting } from './store/projectHostingStore'
import { useAppSettingsStore } from './store/appSettingsStore'
import { isAiConfigured, useAiStore } from './store/aiStore'
import { useGithubAuthStore } from './store/githubAuthStore'
import { useInboxStore } from './store/inboxStore'
import { useWorkbenchLayoutStore } from './store/workbenchLayoutStore'
import { useResolvedTheme } from './lib/theme'
import { prefersReducedMotion } from './lib/disintegrate'
import { circleRevealFrames, SHEET_CLOSE_EASE, SHEET_EXPO, SHEET_SPRING } from './lib/sheetReveal'
import { COMPACT_SHELL_QUERY, NARROW_LAYOUT_QUERY, useMediaQuery } from './lib/useMediaQuery'
import InitialView from './views/InitialView'
import ChangesView from './views/ChangesView'
import AssistantEdge from './components/AssistantEdge'
import { useGitinShiftSync } from './components/Gitin'
import TopBar, { WorkbenchIconRail } from './components/TopBar'
import { FramelessTitleBar } from './components/WindowControls'
import PageFindHost from './components/PageFindHost'
import { isOverlayActive } from './lib/useFocusTrap'
import WorkbenchView, { panelSkeleton as canvas } from './views/WorkbenchView'
import UpdateBadge from './components/UpdateBadge'
import ErrorExplainButton from './components/ErrorExplainButton'
import { useDocumentLanguage, useT } from './lib/i18n'
import { AI_CHAT_MIN_WIDTH } from './lib/chatLayout'
import { HistoryView, StashesView } from './views/workbenchTabs'

const WelcomeView = lazy(() => import('./views/WelcomeView'))
const FileInsightPanel = lazy(() => import('./components/FileInsightPanel'))
const RebasePlannerDialog = lazy(() => import('./components/RebasePlannerDialog'))
const PushReviewSheet = lazy(() => import('./components/PushReviewSheet'))
const PullRequestsView = lazy(() => import('./views/PullRequestsView'))
const CollaboratorsView = lazy(() => import('./views/CollaboratorsView'))
const ActionsView = lazy(() => import('./views/ActionsView'))
const DashboardView = lazy(() => import('./views/DashboardView'))
const MessagesView = lazy(() => import('./views/MessagesView'))
const AiChatView = lazy(() => import('./views/AiChatView'))
const SettingsView = lazy(() => import('./views/SettingsView'))
const AboutView = lazy(() => import('./views/AboutView'))

const ShortcutsDialog = lazy(() => import('./components/ShortcutsDialog'))

// Shown after switching onto a branch whose changes were parked in a stash
// (typically by the blocked-switch dialog), so getting them back is one click.
function BranchStashBanner(): JSX.Element | null {
  const hint = useRepoStore((s) => s.branchStashHint)
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const isBusy = useRepoStore((s) => s.isBusy)
  const restore = useRepoStore((s) => s.restoreBranchStash)
  const dismiss = useRepoStore((s) => s.dismissBranchStashHint)
  const t = useT().topBar
  if (!hint || hint.repoPath !== currentRepoPath) return null

  return (
    <div
      role="status"
      className="flex items-center gap-2 border-b border-command-blue/30 bg-command-blue-soft px-4 py-2 text-body text-command-blue"
    >
      <Archive size={14} className="shrink-0" aria-hidden />
      <span className="flex-1 break-words">{t.branchStashHint(hint.branch)}</span>
      <button type="button" className="btn-secondary h-7 px-3 text-caption" disabled={isBusy} onClick={() => void restore()}>
        {t.restoreStash}
      </button>
      <button
        type="button"
        className="hit-area rounded-sm p-1 text-command-blue transition-colors hover:bg-hover-overlay"
        onClick={dismiss}
        aria-label={t.dismissStashHint}
      >
        <X size={14} />
      </button>
    </div>
  )
}

/**
 * Settings overlay that blooms out of the bottom-left Settings button and folds
 * back into it on close, matching Gitin's radial reveal/retract motion.
 */
function SettingsSheet({ open }: { open: boolean }): JSX.Element | null {
  const [closing, setClosing] = useState(false)
  const [shownOpen, setShownOpen] = useState(open)
  const sheetRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)

  if (shownOpen !== open) {
    setShownOpen(open)
    if (open) setClosing(false)
    else if (!prefersReducedMotion()) setClosing(true)
  }

  useLayoutEffect(() => {
    if (!open) return
    const sheet = sheetRef.current
    if (!sheet || prefersReducedMotion()) return
    const trigger = document.querySelector<HTMLElement>('[data-settings-trigger="true"]')
    const reveal = sheet.animate(circleRevealFrames(sheet, trigger), { duration: 540, easing: SHEET_SPRING })
    const contentAnim = contentRef.current?.animate(
      [{ opacity: 0, transform: 'translate(-12px, 10px)' }, { opacity: 1, transform: 'none' }],
      { duration: 340, delay: 100, easing: SHEET_EXPO, fill: 'backwards' }
    )
    return () => {
      reveal.cancel()
      contentAnim?.cancel()
    }
  }, [open])

  useLayoutEffect(() => {
    if (!closing) return
    const sheet = sheetRef.current
    if (!sheet) {
      setClosing(false)
      return
    }
    const trigger = document.querySelector<HTMLElement>('[data-settings-trigger="true"]')
    const [shut, full] = circleRevealFrames(sheet, trigger)
    const contentAnim = contentRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 140,
      easing: 'ease-out',
      fill: 'forwards'
    })
    const fold = sheet.animate([full, shut], { duration: 420, easing: SHEET_CLOSE_EASE, fill: 'forwards' })
    let live = true
    fold.finished.then(
      () => live && setClosing(false),
      () => undefined
    )
    return () => {
      live = false
      contentAnim?.cancel()
      fold.cancel()
    }
  }, [closing])

  if (!open && !closing) return null

  return (
    <div ref={sheetRef} className="settings-sheet" inert={!open || undefined}>
      <div ref={contentRef} className="settings-sheet-content">
        <SettingsView />
      </div>
    </div>
  )
}

const MIN_CHAT_WIDTH = AI_CHAT_MIN_WIDTH
const MAX_CHAT_WIDTH = 720
const DEFAULT_CHAT_WIDTH = 400
const INBOX_POLL_MS = 5 * 60 * 1000

function App(): JSX.Element {
  const [show, setShow] = useState(false)
  useEffect(() => {
    const open = (): void => setShow(true)
    function onKey(event: KeyboardEvent): void {
      if (event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return
      if (event.defaultPrevented || event.isComposing || isOverlayActive()) return
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || target.matches('input, textarea, select'))) return
      event.preventDefault()
      open()
    }
    window.addEventListener('keydown', onKey)
    window.addEventListener('gitloom:shortcuts', open)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('gitloom:shortcuts', open)
    }
  }, [])

  return (
    <>
      <AppContent />
      <PageFindHost />
      {show && <Suspense fallback={null}><ShortcutsDialog close={() => setShow(false)} /></Suspense>}
    </>
  )
}

function AppContent(): JSX.Element {
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const view = useRepoStore((s) => s.view)
  const openRepository = useRepoStore((s) => s.openRepository)
  const error = useRepoStore((s) => s.error)
  const clearError = useRepoStore((s) => s.clearError)
  const prError = usePullRequestStore((s) => s.error)
  const clearPrError = usePullRequestStore((s) => s.clearError)
  const prSuccessMessage = usePullRequestStore((s) => s.successMessage)
  const clearPrSuccessMessage = usePullRequestStore((s) => s.clearSuccessMessage)
  const detectRemote = usePullRequestStore((s) => s.detectRemote)
  const project = useProjectHosting()
  const githubUrl = project.provider === 'github' ? project.webUrl : null
  const [restored, setRestored] = useState(false)
  const fileInsightOpen = useRepoStore((s) => s.fileInsight !== null)
  const rebasePlannerOpen = useRepoStore((s) => s.rebasePlannerOpen)
  const pushPreviewOpen = useRepoStore((s) => s.pushPreview !== null)
  const colorScheme = useAppSettingsStore((s) => s.settings?.colorScheme ?? 'system')
  const darkSurface = useAppSettingsStore((s) => s.settings?.darkSurface ?? 'graphite')
  const welcomePending = useAppSettingsStore((s) => s.settings?.welcomePending ?? false)
  useResolvedTheme(colorScheme, darkSurface)
  useDocumentLanguage()
  useGitinShiftSync()
  const t = useT().common
  const compactShell = useMediaQuery(COMPACT_SHELL_QUERY)
  const narrowShell = useMediaQuery(NARROW_LAYOUT_QUERY)
  const layoutMode = useWorkbenchLayoutStore((s) => s.mode)
  const panelOpen = useAiStore((s) => s.panelOpen)
  const floating = useAiStore((s) => s.floating)
  const aiConfigured = useAiStore((s) => isAiConfigured(s.settings, s.apiKey))
  const setPanelOpen = useAiStore((s) => s.setPanelOpen)

  const [chatWidth, setChatWidth] = useState(DEFAULT_CHAT_WIDTH)
  const [lastContentView, setLastContentView] = useState<Exclude<ViewName, 'settings' | 'about'>>('changes')
  const draggingRef = useRef(false)

  if (view !== 'settings' && view !== 'about' && lastContentView !== view) {
    setLastContentView(view)
  }

  const handleChatResizeStart = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault()
      draggingRef.current = true
      const startX = e.clientX
      const startWidth = chatWidth
      document.body.style.cursor = 'col-resize'
      document.body.style.userSelect = 'none'

      function onMouseMove(moveEvent: MouseEvent): void {
        if (!draggingRef.current) return
        // Dragging the left edge of the chat: moving left grows the panel.
        const next = startWidth - (moveEvent.clientX - startX)
        setChatWidth(Math.min(MAX_CHAT_WIDTH, Math.max(MIN_CHAT_WIDTH, next)))
      }
      function onMouseUp(): void {
        draggingRef.current = false
        document.body.style.cursor = ''
        document.body.style.userSelect = ''
        document.removeEventListener('pointermove', onMouseMove)
        document.removeEventListener('pointerup', onMouseUp)
        document.removeEventListener('pointercancel', onMouseUp)
      }
      document.addEventListener('pointermove', onMouseMove)
      document.addEventListener('pointerup', onMouseUp)
      document.addEventListener('pointercancel', onMouseUp)
    },
    [chatWidth]
  )

  useEffect(() => {
    void useAiStore.getState().loadSettings()
    async function restore(): Promise<void> {
      const lastRepositoryPath = useAppSettingsStore.getState().settings?.lastRepositoryPath
      if (lastRepositoryPath) await openRepository(lastRepositoryPath)
      if (document.documentElement.dataset.browserPreview === 'true') {
        setPanelOpen(true)
      }
    }
    void restore().finally(() => setRestored(true))
    // Runs once on startup to restore the last-opened repository, mirroring
    // RepositoryService's behavior in the WinUI app. The dependencies are store
    // actions, whose references never change.
  }, [openRepository, setPanelOpen])

  useEffect(() => {
    void refreshProject(currentRepoPath)
  }, [currentRepoPath])

  useLayoutEffect(() => {
    // 两个本地仓库可共用同一远端，切换路径时也要重建 PR 会话。
    if (currentRepoPath && githubUrl) void detectRemote()
    else usePullRequestStore.getState().reset()
  }, [currentRepoPath, githubUrl, detectRemote])

  useEffect(() => {
    if (currentRepoPath && destination(project, view) !== 'native') useRepoStore.getState().setView('changes')
  }, [currentRepoPath, project, view])

  // Pull Requests follow the checked-out branch: switching branches (here or
  // from a terminal) brings up that branch's open PR.
  const checkedOutBranch = useRepoStore((s) => s.status?.branch ?? null)
  const prSessionUser = usePullRequestStore((s) => s.user?.login ?? null)
  useEffect(() => {
    if (githubUrl && checkedOutBranch && prSessionUser) void usePullRequestStore.getState().syncWithBranch(checkedOutBranch)
  }, [githubUrl, checkedOutBranch, prSessionUser])

  // A switch made outside the app (terminal, editor) only shows up through the
  // status poll; History and the branch list have to follow it too. Switches
  // made here already refresh both while the store is busy.
  const lastBranchRef = useRef<{ repo: string | null; branch: string | null } | null>(null)
  useEffect(() => {
    const previous = lastBranchRef.current
    lastBranchRef.current = { repo: currentRepoPath, branch: checkedOutBranch }
    if (!previous || previous.repo !== currentRepoPath || !previous.branch || !checkedOutBranch) return
    if (previous.branch === checkedOutBranch) return
    const repo = useRepoStore.getState()
    if (repo.isBusy) return
    void repo.refreshLog()
    void repo.refreshBranches()
  }, [currentRepoPath, checkedOutBranch])

  // Only narrow windows tuck the docked chat aside. Settings pages keep the
  // floating assistant available; its sheet overlays without blocking the
  // form underneath (scrolling and clicks pass through outside the sheet).
  const chatAutoCollapsedRef = useRef(false)
  const tuckChat = compactShell && !floating
  useEffect(() => {
    const ai = useAiStore.getState()
    if (tuckChat) {
      if (ai.panelOpen && !ai.isBusy && !ai.messages.some((m) => m.toolCalls?.some((c) => c.status === 'pending'))) {
        chatAutoCollapsedRef.current = true
        ai.setPanelOpen(false)
      }
    } else if (chatAutoCollapsedRef.current) {
      chatAutoCollapsedRef.current = false
      if (!ai.panelOpen) ai.setPanelOpen(true)
    }
  }, [tuckChat])

  useEffect(() => {
    if (!prSuccessMessage) return
    const id = setTimeout(() => clearPrSuccessMessage(), 5000)
    return () => clearTimeout(id)
  }, [prSuccessMessage, clearPrSuccessMessage])

  // External editors change files on disk — refresh when the window is focused
  // again, and lightly poll while visible so Changes stays in sync without
  // having to leave/re-open the repository.
  useEffect(() => {
    if (!currentRepoPath) return

    const STATUS_POLL_MS = 8000
    let pollId: ReturnType<typeof setInterval> | null = null

    function refreshFromDisk(): void {
      const { currentRepoPath: path, isBusy, refreshStatus } = useRepoStore.getState()
      if (!path || isBusy) return
      // Skip background polls while the document is hidden — focus handler
      // refreshes immediately when the window returns.
      if (document.visibilityState !== 'visible') return
      void refreshStatus({ background: true })
    }

    function startPolling(): void {
      if (pollId !== null) return
      pollId = setInterval(refreshFromDisk, STATUS_POLL_MS)
    }

    function stopPolling(): void {
      if (pollId === null) return
      clearInterval(pollId)
      pollId = null
    }

    function onFocus(): void {
      void useRepoStore.getState().refreshSelectedFile()
      void refreshProject(useRepoStore.getState().currentRepoPath)
      refreshFromDisk()
      startPolling()
    }

    function onBlur(): void {
      stopPolling()
    }

    function onVisibility(): void {
      if (document.visibilityState === 'visible') onFocus()
      else onBlur()
    }

    if (document.visibilityState === 'visible') startPolling()

    window.addEventListener('focus', onFocus)
    window.addEventListener('blur', onBlur)
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      stopPolling()
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('blur', onBlur)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [currentRepoPath])

  // Lives here, not in the Messages view, so the program checks and warns from
  // the moment it starts: with no repository open, and on any tab. Signing in or
  // out changes whose invitations these are, so that checks again too.
  const prLogin = usePullRequestStore((s) => s.user?.login)
  const startScreenLogin = useGithubAuthStore((s) => s.user?.login)
  const refreshInbox = useInboxStore((s) => s.refresh)
  const inboxEnabled = currentRepoPath ? destination(project, 'messages') === 'native' : restored
  useEffect(() => {
    if (inboxEnabled) void refreshInbox()
    // oxlint-disable-next-line react/exhaustive-effect-dependencies -- prLogin and startScreenLogin are the triggers: signing in or out changes whose invitations these are
  }, [inboxEnabled, prLogin, startScreenLogin, refreshInbox])
  useEffect(() => {
    if (!inboxEnabled) return
    const id = setInterval(() => void refreshInbox(), INBOX_POLL_MS)
    const stopListening = window.api.app.onNotificationClicked(() => useRepoStore.getState().setView('messages'))
    return () => {
      clearInterval(id)
      stopListening()
    }
  }, [inboxEnabled, refreshInbox])

  const withChrome = (content: JSX.Element): JSX.Element => (
    <div className="flex h-screen flex-col overflow-hidden bg-midnight-base">
      {currentRepoPath ? <WorkspaceTabBar compact={narrowShell} /> : <FramelessTitleBar />}
      <div className="min-h-0 flex-1 overflow-hidden">{content}</div>
    </div>
  )

  if (welcomePending) return withChrome(<Suspense fallback={canvas}><WelcomeView /></Suspense>)

  if (view === 'about') {
    return withChrome(<Suspense fallback={canvas}><AboutView /></Suspense>)
  }

  // The chat's left edge resizes it, docked or out over the work.
  const resizeHandle = (className: string): JSX.Element => (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={t.resizeAiChat}
      aria-valuemin={MIN_CHAT_WIDTH}
      aria-valuemax={MAX_CHAT_WIDTH}
      aria-valuenow={chatWidth}
      // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- an ARIA window splitter (separator with a value): focusable on purpose
      tabIndex={0}
      onPointerDown={handleChatResizeStart}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') {
          e.preventDefault()
          setChatWidth((w) => Math.min(MAX_CHAT_WIDTH, w + 16))
        } else if (e.key === 'ArrowRight') {
          e.preventDefault()
          setChatWidth((w) => Math.max(MIN_CHAT_WIDTH, w - 16))
        }
      }}
      // No divider: the panel's own surface sets it apart, and the grip only lights up under the pointer.
      className={`touch-none w-1 cursor-col-resize bg-transparent transition-colors hover:bg-command-blue/40 active:bg-command-blue/60 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-command-blue ${className}`}
    />
  )

  // Closed, the assistant waits on this edge; unpinned, the chat grows out of it over the work.
  const assistantEdge = (open: boolean): JSX.Element => (
    <AssistantEdge open={open} width={Math.min(Math.max(MIN_CHAT_WIDTH, chatWidth), window.innerWidth - 16)} label={t.aiChat}>
      {resizeHandle('absolute inset-y-0 left-0 z-10')}
      <Suspense fallback={canvas}><AiChatView /></Suspense>
    </AssistantEdge>
  )

  if (!currentRepoPath) {
    if (view === 'settings') return withChrome(<Suspense fallback={canvas}><SettingsView /></Suspense>)
    if (view === 'messages') {
      return withChrome(<Suspense fallback={canvas}><MessagesView /></Suspense>)
    }
    return withChrome(
      <div className="relative h-full overflow-hidden">
        {restored && <InitialView />}
        <UpdateBadge />
        {/* Without a repository Gitin can still clone one or change the theme, but only with an AI that works. */}
        {aiConfigured && assistantEdge(panelOpen)}
      </div>
    )
  }

  const errors = [error, prError].filter(Boolean) as string[]
  const dockedChat = panelOpen && !floating && !compactShell
  const overlayChat = panelOpen && (floating || compactShell)
  const workbenchShell = !narrowShell && layoutMode === 'workbench'
  const standardSidebarShell = !narrowShell && !workbenchShell
  const settingsOpen = view === 'settings'
  const requestedView = settingsOpen ? lastContentView : view
  const baseView = destination(project, requestedView) === 'native' ? requestedView : 'changes'
  const showWorkbench = workbenchShell && (baseView === 'changes' || baseView === 'history' || baseView === 'stash')

  return (
    <div className="nl-shell flex h-screen flex-col overflow-hidden">
      <WorkspaceTabBar compact={narrowShell} />
      <div className={`flex min-h-0 min-w-0 flex-1 overflow-hidden ${standardSidebarShell ? 'flex-row' : 'flex-col'}`}>
      <TopBar />
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        {workbenchShell && <WorkbenchIconRail />}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {errors.map((message, index) => (
            <div
              key={`${index}-${message}`}
              role="alert"
              className="flex items-center gap-2 border-b border-danger-red/30 bg-danger-red-soft px-3.5 py-1.5 text-caption text-danger-red"
            >
              <AlertCircle size={13} className="shrink-0" aria-hidden />
              <span className="flex-1 break-words">
                {message}
                <ErrorExplainButton error={message} />
              </span>
              <button
                type="button"
                className="hit-area rounded-sm p-1 text-danger-red transition-colors hover:bg-hover-overlay"
                onClick={() => {
                  if (message === error) clearError()
                  if (message === prError) clearPrError()
                }}
                aria-label={t.dismissError}
              >
                <X size={13} />
              </button>
            </div>
          ))}
          {prSuccessMessage && (
            <div
              role="status"
              className="flex items-center gap-2 border-b border-success-green/30 bg-success-green-soft px-3.5 py-1.5 text-caption text-success-green"
            >
              <CheckCircle2 size={13} className="shrink-0" aria-hidden />
              <span className="flex-1 break-words">{prSuccessMessage}</span>
              <button
                type="button"
                className="hit-area rounded-sm p-1 text-success-green transition-colors hover:bg-hover-overlay"
                onClick={clearPrSuccessMessage}
                aria-label={t.dismissSuccess}
              >
                <X size={13} />
              </button>
            </div>
          )}
          <BranchStashBanner />
          {/* The chat and its island live on this area's right edge. */}
          <div className="relative flex min-h-0 flex-1">
            <main className="view-enter relative min-w-0 flex-1 overflow-hidden">
              <div className="h-full w-full" inert={settingsOpen || undefined}>
                {fileInsightOpen && <Suspense fallback={null}><FileInsightPanel /></Suspense>}
                {showWorkbench ? (
                  <WorkbenchView />
                ) : (
                  <Suspense fallback={canvas}>
                    {baseView === 'changes' && <ChangesView />}
                    {baseView === 'history' && <HistoryView key={currentRepoPath} />}
                    {baseView === 'stash' && <StashesView key={currentRepoPath} />}
                    {baseView === 'pullRequests' && <PullRequestsView />}
                    {baseView === 'actions' && <ActionsView />}
                    {baseView === 'collaborators' && <CollaboratorsView />}
                    {baseView === 'dashboard' && <DashboardView />}
                    {baseView === 'messages' && <MessagesView />}
                  </Suspense>
                )}
              </div>
              <Suspense fallback={null}><SettingsSheet open={settingsOpen} /></Suspense>
            </main>

            {dockedChat && (
              <>
                {resizeHandle('shrink-0')}
                <aside
                  className="assistant-dock flex h-full shrink-0 flex-col overflow-hidden border-l border-default-border bg-obsidian-panel/95"
                  style={{ width: Math.max(MIN_CHAT_WIDTH, chatWidth), minWidth: MIN_CHAT_WIDTH }}
                  aria-label={t.aiChat}
                >
                  <Suspense fallback={canvas}><AiChatView /></Suspense>
                </aside>
              </>
            )}

            {assistantEdge(overlayChat)}
          </div>
        </div>
      </div>

      {rebasePlannerOpen && <Suspense fallback={null}><RebasePlannerDialog /></Suspense>}
      <Suspense fallback={null}>
        <AnimatePresence>{pushPreviewOpen && <PushReviewSheet />}</AnimatePresence>
      </Suspense>
      </div>
    </div>
  )
}

export default App
