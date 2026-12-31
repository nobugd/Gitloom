import WorkspaceDot from './WorkspaceDot'
import { workspaceSections, pickWorkspaceTargetRepo } from '../lib/workspaces'
import { useRef } from 'react'
import { useFocusTrap } from '../lib/useFocusTrap'
import { activatePushOrSync } from '../store/projectHostingStore'
import { createPortal } from 'react-dom'
import { Command } from 'cmdk'
import { AnimatePresence, m } from 'motion/react'
import {
  Archive,
  Bot,
  Clock,
  FileDiff,
  FolderGit2,
  GitBranch,
  IdCard,
  Keyboard,
  LayoutPanelTop,
  ListChecks,
  LockOpen,
  Moon,
  Palette,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Smile,
  Stethoscope,
  Sun,
  UploadCloud
} from 'lucide-react'
import { useRepoStore, type ViewName } from '../store/repoStore'
import { useAppSettingsStore } from '../store/appSettingsStore'
import { useWorkbenchLayoutStore } from '../store/workbenchLayoutStore'
import { openSettings, type SettingsTab } from '../lib/openAiSettings'
import { DARK_SURFACES } from '../../../shared/settings'
import { selectDarkSurface } from './DarkSurfaceButton'
import { resolveTheme, switchThemeWithTransition } from '../lib/theme'
import { useT } from '../lib/i18n'

const MOD_KEY = typeof navigator !== 'undefined' && /mac/i.test(navigator.platform) ? '⌘' : 'Ctrl'

const SETTINGS_ITEMS: { id: SettingsTab; icon: typeof SlidersHorizontal }[] = [
  { id: 'general', icon: SlidersHorizontal },
  { id: 'identity', icon: IdCard },
  { id: 'security', icon: ShieldCheck },
  { id: 'ai', icon: Bot },
  { id: 'aiRules', icon: ListChecks },
  { id: 'gitin', icon: Smile },
  { id: 'appearance', icon: Palette },
  { id: 'diagnostics', icon: Stethoscope }
]

export default function CommandPalette({ open, close }: { open: boolean; close: () => void }): JSX.Element | null {
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const groups = useRepoStore((s) => s.repoGroups)
  const openWorkspace = useRepoStore((s) => s.openWorkspace)
  const recentRepos = useRepoStore((s) => s.recentRepos)
  const branches = useRepoStore((s) => s.branches)
  const status = useRepoStore((s) => s.status)
  const lockedFiles = useRepoStore((s) => s.lockedFiles)
  const setView = useRepoStore((s) => s.setView)
  const leaveView = useRepoStore((s) => s.leaveView)
  const openRepository = useRepoStore((s) => s.openRepository)
  const switchBranch = useRepoStore((s) => s.switchBranch)
  const panel = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  useFocusTrap(panel, open, { onEscape: close, initialFocusRef: input })
  const refreshStatus = useRepoStore((s) => s.refreshStatus)
  const refreshBranches = useRepoStore((s) => s.refreshBranches)
  const refreshLog = useRepoStore((s) => s.refreshLog)
  const unlockFiles = useRepoStore((s) => s.unlockFiles)
  const layoutMode = useWorkbenchLayoutStore((s) => s.mode)
  const toggleLayoutMode = useWorkbenchLayoutStore((s) => s.toggleMode)
  const updateSettings = useAppSettingsStore((s) => s.updateSettings)
  const colorScheme = useAppSettingsStore((s) => s.settings?.colorScheme ?? 'system')
  const darkSurface = useAppSettingsStore((s) => s.settings?.darkSurface ?? 'graphite')
  const isDark = resolveTheme(colorScheme).startsWith('dark')

  const all = useT()
  const t = all.topBar.commandPalette
  const topBar = all.topBar
  const appearance = all.settings.appearance
  const surfaceKeywords = { graphite: '灰黑', obsidian: '深邃黑', slate: '石板灰', sapphire: '蓝雾 蓝宝石 深蓝' }
  const settingsTabs = all.settings.tabs

  function run(action: () => void): void {
    close()
    action()
  }

  const views: { id: ViewName; label: string; icon: typeof FileDiff }[] = [
    { id: 'changes', label: topBar.tabs.changes, icon: FileDiff },
    { id: 'history', label: topBar.tabs.history, icon: Clock },
    { id: 'stash', label: topBar.tabs.stash, icon: Archive }
  ]

  return createPortal(
    <AnimatePresence>
      {open && (
        <m.div
          key="cmdk-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15, ease: 'easeOut' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) close()
          }}
          className="fixed inset-0 z-[70] flex items-start justify-center bg-modal-scrim/75 px-4 pt-[min(14vh,120px)] backdrop-blur-[3px]"
          role="presentation"
        >
          <m.div
            key="cmdk-dialog"
            ref={panel}
            role="dialog"
            aria-modal="true"
            aria-label={t.trigger}
            initial={{ opacity: 0, y: -12, scale: 0.975 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8, scale: 0.985 }}
            transition={{ type: 'spring', stiffness: 520, damping: 36, mass: 0.7 }}
            className="cmdk-shell w-full max-w-[560px] overflow-hidden rounded-[13px] border border-default-border bg-obsidian-panel shadow-floating"
          >
            <Command label={t.trigger} loop>
              <div className="flex items-center gap-2.5 border-b border-default-border px-3.5 py-2.5">
                <Search size={15} className="shrink-0 text-tertiary-text" aria-hidden />
                <Command.Input
                  ref={input}
                  placeholder={t.placeholder}
                  className="w-full bg-transparent text-[13.5px] text-primary-text outline-none placeholder:text-tertiary-text"
                />
                <kbd className="hidden shrink-0 rounded border border-default-border bg-coal-raised px-1.5 py-0.5 font-mono text-[10px] text-tertiary-text sm:inline">
                  Esc
                </kbd>
              </div>

              <Command.List className="max-h-[min(56vh,390px)] overflow-y-auto p-1.5">
                <Command.Empty className="px-3 py-8 text-center text-caption text-tertiary-text">
                  {t.empty}
                </Command.Empty>

                <Command.Group heading={t.groupActions} className="cmdk-group">
                  {currentRepoPath && status?.branch && (
                    <Command.Item
                      value={`${t.pushOrSync} push sync publish ${status.branch}`}
                      onSelect={() => run(activatePushOrSync)}
                      className="cmdk-item"
                    >
                      <UploadCloud size={14} className="shrink-0 text-command-blue" aria-hidden />
                      <span className="truncate">{t.pushOrSync}</span>
                      <span className="ml-auto font-mono text-[11px] text-tertiary-text">{status.branch}</span>
                    </Command.Item>
                  )}
                  {currentRepoPath && (
                    <Command.Item
                      value={`${t.refreshStatus} refresh status reload`}
                      onSelect={() =>
                        run(() => {
                          void Promise.all([refreshStatus(), refreshBranches(), refreshLog()])
                        })
                      }
                      className="cmdk-item"
                    >
                      <RefreshCw size={14} className="shrink-0 text-secondary-text" aria-hidden />
                      <span className="truncate">{t.refreshStatus}</span>
                    </Command.Item>
                  )}
                  {currentRepoPath && lockedFiles.length > 0 && (
                    <Command.Item
                      value={`${t.unlockAllLocked(lockedFiles.length)} unlock locked files`}
                      onSelect={() => run(() => { void unlockFiles(lockedFiles) })}
                      className="cmdk-item"
                    >
                      <LockOpen size={14} className="shrink-0 text-warning-amber" aria-hidden />
                      <span className="truncate">{t.unlockAllLocked(lockedFiles.length)}</span>
                    </Command.Item>
                  )}
                  {currentRepoPath && (
                    <Command.Item
                      value={`${layoutMode === 'workbench' ? topBar.switchToStandard : topBar.switchToWorkbench} layout workbench standard`}
                      onSelect={() => run(toggleLayoutMode)}
                      className="cmdk-item"
                    >
                      <LayoutPanelTop size={14} className="shrink-0 text-secondary-text" aria-hidden />
                      <span className="truncate">
                        {layoutMode === 'workbench' ? topBar.switchToStandard : topBar.switchToWorkbench}
                      </span>
                    </Command.Item>
                  )}
                  <Command.Item
                    value={`${t.toggleTheme} theme dark light appearance`}
                    onSelect={() =>
                      run(() => {
                        const next = isDark ? 'light' : 'dark'
                        const trigger = document.querySelector<HTMLElement>('[data-theme-trigger]')
                        switchThemeWithTransition(next, trigger, () => void updateSettings({ colorScheme: next }), darkSurface)
                      })
                    }
                    className="cmdk-item"
                  >
                    {isDark ? (
                      <Sun size={14} className="shrink-0 text-warning-amber" aria-hidden />
                    ) : (
                      <Moon size={14} className="shrink-0 text-command-blue" aria-hidden />
                    )}
                    <span className="truncate">{t.toggleTheme}</span>
                  </Command.Item>
                  {DARK_SURFACES.map((surface) => (
                    <Command.Item key={surface} className="cmdk-item"
                      value={`${appearance.darkSurface} ${appearance.surfaces[surface]} ${surface} dark background surface ${surfaceKeywords[surface]}`}
                      onSelect={() => run(() => selectDarkSurface(surface, document.querySelector('[data-theme-trigger]')))}>
                      <Palette size={14} className="shrink-0 text-secondary-text" aria-hidden />
                      <span className="truncate">{appearance.darkSurface} · {appearance.surfaces[surface]}</span>
                    </Command.Item>
                  ))}
                  <Command.Item
                    value={`${topBar.shortcuts.title} keyboard shortcuts ?`}
                    onSelect={() => run(() => window.dispatchEvent(new Event('gitloom:shortcuts')))}
                    className="cmdk-item"
                  >
                    <Keyboard size={14} aria-hidden />
                    {topBar.shortcuts.title}
                    <kbd className="ml-auto text-tertiary-text">?</kbd>
                  </Command.Item>
                </Command.Group>

                {currentRepoPath && branches.length > 0 && (
                  <Command.Group heading={t.groupBranches} className="cmdk-group">
                    {branches.map((branch) => (
                      <Command.Item
                        key={branch.name}
                        value={`branch ${branch.name}`}
                        onSelect={() =>
                          run(() => {
                            if (!branch.isCurrent) void switchBranch(branch.name)
                          })
                        }
                        className="cmdk-item"
                      >
                        <GitBranch size={14} className={`shrink-0 ${branch.isCurrent ? 'text-command-blue' : 'text-secondary-text'}`} aria-hidden />
                        <span className="truncate font-mono text-[12.5px]">{branch.name}</span>
                        {branch.isCurrent && (
                          <span className="ml-auto rounded-pill bg-command-blue-soft px-1.5 py-px text-[10px] font-medium text-command-blue">
                            {t.currentBadge}
                          </span>
                        )}
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {groups.length > 0 && (
                  <Command.Group heading={all.initial.workspaces} className="cmdk-group">
                    {groups.map((group) => (
                      <Command.Item key={group.id} value={all.initial.workspaces + ' ' + group.name + ' ' + group.id}
                        disabled={!pickWorkspaceTargetRepo(group, recentRepos)}
                        onSelect={() => run(() => leaveView(() => void openWorkspace(group.id)))} className="cmdk-item">
                        <WorkspaceDot color={group.color} />
                        <span className="truncate">{group.name}</span>
                        <span className="ml-auto text-[11px] tabular-nums text-tertiary-text">{group.repoOrder.length}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {recentRepos.length > 0 && (
                  <Command.Group heading={t.groupRepos} className="cmdk-group">
                    {workspaceSections(groups, recentRepos, currentRepoPath).flatMap(({ group, members }) =>
                      members.filter((r) => !r.missing).map((repo) => {
                        const active = repo.path === currentRepoPath
                        return (
                          <Command.Item
                            key={repo.path}
                            value={`repo ${repo.name} ${repo.path} ${group?.name ?? ''}`}
                            onSelect={() =>
                              run(() => {
                                if (!active) leaveView(() => void openRepository(repo.path))
                              })
                            }
                            className="cmdk-item"
                          >
                            <FolderGit2 size={14} className={`shrink-0 ${active ? 'text-command-blue' : 'text-secondary-text'}`} aria-hidden />
                            <span className="truncate">{repo.name}</span>
                            {group && <span className="flex max-w-[32%] items-center gap-1 rounded bg-coal-raised px-1.5 text-caption text-secondary-text">
                              <WorkspaceDot color={group.color} /><span className="truncate">{group.name}</span>
                            </span>}
                            {active ? (
                              <span className="ml-auto rounded-pill bg-command-blue-soft px-1.5 py-px text-[10px] font-medium text-command-blue">
                                {t.currentBadge}
                              </span>
                            ) : (
                              <span className="ml-auto max-w-[48%] truncate font-mono text-[10.5px] text-tertiary-text">
                                {repo.path}
                              </span>
                            )}
                          </Command.Item>
                        )
                      }))}
                  </Command.Group>
                )}

                {currentRepoPath && (
                  <Command.Group heading={t.groupViews} className="cmdk-group">
                    {views.map(({ id, label, icon: Icon }) => (
                      <Command.Item
                        key={id}
                        value={`view ${label} ${id}`}
                        onSelect={() => run(() => setView(id))}
                        className="cmdk-item"
                      >
                        <Icon size={14} className="shrink-0 text-secondary-text" aria-hidden />
                        <span className="truncate">{label}</span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                <Command.Group heading={t.groupSettings} className="cmdk-group">
                  {SETTINGS_ITEMS.map(({ id, icon: Icon }) => {
                    const label = settingsTabs[id]
                    return (
                      <Command.Item
                        key={id}
                        value={`settings ${label} ${id}`}
                        onSelect={() => run(() => openSettings(id))}
                        className="cmdk-item"
                      >
                        <Icon size={14} className="shrink-0 text-secondary-text" aria-hidden />
                        <span className="truncate">{label}</span>
                        <span className="ml-auto text-[11px] text-tertiary-text">{all.settings.title}</span>
                      </Command.Item>
                    )
                  })}
                </Command.Group>
              </Command.List>

              <footer className="flex items-center justify-between border-t border-default-border bg-coal-raised/45 px-3.5 py-1.5 text-[11px] text-tertiary-text">
                <span className="flex items-center gap-3">
                  <span>↑↓ {t.navHint}</span>
                  <span>↵ {t.runHint}</span>
                  <span>Esc {t.closeHint}</span>
                </span>
                <span className="font-mono">{MOD_KEY}+K</span>
              </footer>
            </Command>
          </m.div>
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
