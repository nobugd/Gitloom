import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import * as Menu from '@radix-ui/react-dropdown-menu'
import { ArrowLeft, Check, ChevronDown, Layers, Plus, Settings2, TriangleAlert } from 'lucide-react'
import type { RecentRepository } from '../../../shared/git'
import { useT } from '../lib/i18n'
import { basename, pathKey } from '../lib/path'
import { useClickOutside } from '../lib/useClickOutside'
import { isOverlayActive } from '../lib/useFocusTrap'
import { useMenuKeyboard } from '../lib/useMenuKeyboard'
import { orderedGroupRepos, workspaceColorVar } from '../lib/workspaces'
import { createWorkspace, useRepoStore } from '../store/repoStore'
import type { WorkbenchHeaderStyle } from '../store/workbenchLayoutStore'
import { LaneMark } from './RepoLane'
import { useProjectMenu } from './TopBar'
import { handleTitleBarDoubleClick, WindowControls } from './WindowControls'
import WorkspaceDot from './WorkspaceDot'
import WorkspaceManagerDialog from './WorkspaceManagerDialog'

const button = 'flex h-[26px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] px-2 transition-colors hover:bg-hover-overlay hover:text-primary-text'
const tabButton = 'ws-tab-item relative flex h-[26px] shrink-0 items-center justify-center gap-1.5 rounded-[6px] border border-transparent px-2.5 transition-colors hover:bg-hover-overlay hover:text-primary-text'
const panel = 'z-[70] max-h-[75vh] w-72 overflow-auto rounded-lg border border-default-border bg-obsidian-panel p-1 text-body text-primary-text shadow-floating'
const item = 'flex w-full items-center gap-2 rounded px-2 py-1.5 text-left hover:bg-hover-overlay focus-visible:bg-hover-overlay data-[highlighted]:bg-hover-overlay disabled:opacity-50'
const dragType = 'application/x-gitloom-tab'

interface WorkspaceTabBarProps {
  compact?: boolean
  workbenchMode?: WorkbenchHeaderStyle
  contextSlot?: ReactNode
  rightSlot?: ReactNode
}

export default function WorkspaceTabBar({ compact = false, workbenchMode, contextSlot, rightSlot }: WorkspaceTabBarProps): JSX.Element | null {
  const unified = workbenchMode === 'unified'
  const height = unified ? 38 : 34
  const { initial: t, topBar, ui } = useT()
  const path = useRepoStore((s) => s.currentRepoPath)
  const groups = useRepoStore((s) => s.repoGroups)
  const repos = useRepoStore((s) => s.recentRepos)
  const badges = useRepoStore((s) => s.repoTabBadges)
  const checks = useRepoStore((s) => s.recentRepoChecks)
  const leaveView = useRepoStore((s) => s.leaveView)
  const closeRepository = useRepoStore((s) => s.closeRepository)
  const openRepository = useRepoStore((s) => s.openRepository)
  const openWorkspace = useRepoStore((s) => s.openWorkspace)
  const moveRepoToGroup = useRepoStore((s) => s.moveRepoToGroup)
  const reorderGroupRepo = useRepoStore((s) => s.reorderGroupRepo)
  const setError = useRepoStore((s) => s.setError)
  const [left, setLeft] = useState(0)
  const [menu, setMenu] = useState<'switch' | 'add' | 'assign' | null>(null)
  const [filter, setFilter] = useState('')
  const [manager, setManager] = useState<string | null>(null)
  const [context, setContext] = useState<{ repo: RecentRepository; x: number; y: number } | null>(null)
  const switcher = useRef<HTMLButtonElement>(null)
  const add = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const activeTab = useRef<HTMLButtonElement>(null)
  const close = useCallback(() => setMenu(null), [])
  const projects = useProjectMenu(close)
  useClickOutside([switcher, add, popup], close)
  useMenuKeyboard(popup, !!menu, close)
  const current = repos.find((r) => path && pathKey(r.path) === pathKey(path))
  const group = groups.find((g) => g.id === current?.groupId)
  const tabs = useMemo(() => group ? orderedGroupRepos(group, repos) : path
    ? [current || { path, name: basename(path), groupId: null, missing: false }] : [], [group, repos, current, path])
  const color = workspaceColorVar(group?.color)

  useEffect(() => {
    // 切换顶栏样式会改变标签区宽度，重新定位当前仓库并尊重系统的减少动画设置。
    if (current) activeTab.current?.scrollIntoView({
      inline: 'nearest',
      block: 'nearest',
      behavior: workbenchMode && !window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'smooth' : 'auto'
    })
  }, [current, workbenchMode])

  useEffect(() => {
    if (!group || menu || context) return
    function shortcut(e: KeyboardEvent): void {
      if (e.defaultPrevented || e.isComposing || e.altKey || isOverlayActive()) return
      const valid = tabs.filter((r) => !r.missing)
      let index: number
      if (e.ctrlKey && e.key === 'Tab' && valid.length >= 2) {
        const position = valid.findIndex((r) => r === current)
        index = e.shiftKey ? (position <= 0 ? valid.length - 1 : position - 1) : (position + 1) % valid.length
      } else {
        if (!(e.metaKey || e.ctrlKey) || e.shiftKey || !/^[1-9]$/.test(e.key)) return
        if (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest('input,textarea,select'))) return
        index = Number(e.key) - 1
      }
      const target = valid[index]
      if (!target) return
      e.preventDefault()
      if (target !== current) leaveView(() => void openRepository(target.path))
    }
    window.addEventListener('keydown', shortcut)
    return () => window.removeEventListener('keydown', shortcut)
  }, [group, menu, context, tabs, current, leaveView, openRepository])

  if (!path) return null
  const candidates = repos.filter((r) => r.groupId !== group?.id)
  const title = group?.name ?? t.noFolder
  const report = (err: unknown): void => setError(err instanceof Error ? err.message : String(err))
  const assign = (repo: string, id: string | null): void => {
    close()
    void moveRepoToGroup(repo, id)
  }

  async function addFolder(): Promise<void> {
    close()
    try {
      const folder = await window.api.dialogs.openDirectory()
      if (folder && group) leaveView(() => void openRepository(folder, group.id))
    } catch (err) {
      report(err)
    }
  }

  return (
    <div data-tauri-drag-region onDoubleClick={handleTitleBarDoubleClick}
      style={{ height }}
      className={`ws-tab-bar flex shrink-0 select-none items-center border-b border-default-border bg-obsidian-panel text-caption text-secondary-text ${workbenchMode ? '' : 'gap-0.5 pl-1'}`}>
      <div className={workbenchMode ? 'flex w-[38px] shrink-0 items-center justify-center' : 'contents'}>
        <button type="button" title={topBar.backToRecents} aria-label={topBar.backToRecents}
          className={workbenchMode
            ? 'flex size-[30px] items-center justify-center rounded-[5px] hover:bg-hover-overlay hover:text-primary-text'
            : button + ' mr-0.5 w-[30px] px-0'}
          onClick={() => leaveView(closeRepository)}>
          {workbenchMode ? <LaneMark size={18} /> : <ArrowLeft size={14} />}
        </button>
      </div>
      <button ref={switcher} type="button" className={button} aria-haspopup="menu" aria-expanded={menu === 'switch'} title={title}
        onClick={(e) => { setLeft(e.currentTarget.getBoundingClientRect().left); setMenu(menu === 'switch' ? null : 'switch') }}>
        {group ? <WorkspaceDot color={group.color} /> : <Layers size={13} />}
        <span className={compact || unified ? 'max-w-[14vw] truncate' : 'max-w-[180px] truncate'}>{title}</span>
        <span className="rounded bg-coal-raised/80 px-1 text-[10.5px] tabular-nums">{tabs.length}</span><ChevronDown size={11} />
      </button>
      <span className="mx-1 h-3.5 w-px shrink-0 bg-default-border/80" aria-hidden />
      <div className="flex h-full min-w-0 items-center gap-1 overflow-x-auto [scrollbar-width:none]" onWheel={(e) => {
        if (!e.deltaX && !e.ctrlKey) e.currentTarget.scrollLeft += e.deltaY
      }}>
        {tabs.map((repo) => {
          const active = !group || repo === current
          const badge = badges[repo.path]
          const check = checks[repo.path]
          const dirty = badge?.localChanges || check?.localChanges || 0
          const tooltip = [badge?.branch ?? check?.branch, repo.missing ? topBar.folderMissing(repo.path) : repo.path, dirty > 0 && t.uncommitted + ' · ' + dirty].filter(Boolean).join('\n')
          return <button key={repo.path} type="button" ref={active ? activeTab : undefined} aria-current={active ? 'page' : undefined}
            title={tooltip} aria-disabled={repo.missing} draggable={!!group}
            className={tabButton + (active ? ' bg-coal-raised border-default-border font-medium text-primary-text' : '')}
            onClick={() => { if (!active && !repo.missing) leaveView(() => void openRepository(repo.path)) }}
            onDragStart={(e) => { e.dataTransfer.setData(dragType, repo.path); e.dataTransfer.effectAllowed = 'move' }}
            onDragOver={(e) => { if (group && e.dataTransfer.types.includes(dragType)) e.preventDefault() }}
            onDrop={(e) => {
              e.preventDefault()
              if (group) void reorderGroupRepo(group.id, e.dataTransfer.getData(dragType), repo.path)
            }}
            onContextMenu={(e) => { e.preventDefault(); setContext({ repo, x: e.clientX, y: e.clientY }) }}>
            {repo.missing ? <TriangleAlert size={13} className="text-warning-amber" /> :
              group ? !workbenchMode && <span className={active ? 'flex' : 'flex opacity-50'}><WorkspaceDot color={group.color} /></span>
                : active && <span className="size-1.5 rounded-full bg-command-blue" aria-hidden />}
            <span className="max-w-[180px] truncate">{repo.name}</span>
            {dirty > 0 && <span className="size-1.5 rounded-full bg-warning-amber" aria-label={t.uncommitted} />}
            {active && group && color && <span className="pointer-events-none absolute inset-x-2.5 bottom-0 h-[2px] rounded-full opacity-80" style={{ backgroundColor: color }} aria-hidden />}
          </button>
        })}
      </div>
      <button type="button" className={button + ' ml-0.5'} ref={add} aria-haspopup="menu" aria-expanded={menu === 'add' || menu === 'assign'}
        title={group ? t.addWorkspaceRepo : t.assignWorkspace} aria-label={group ? t.addWorkspaceRepo : t.assignWorkspace}
        onClick={(e) => { setLeft(e.currentTarget.getBoundingClientRect().left); setFilter(''); setMenu(menu && menu !== 'switch' ? null : group ? 'add' : 'assign') }}>
        <Plus size={13} />
      </button>
      {contextSlot && <span className="mx-1 h-3.5 w-px shrink-0 bg-default-border" aria-hidden />}
      {contextSlot}
      <span data-tauri-drag-region className={unified ? 'h-full min-w-10 flex-1' : 'h-full min-w-5 flex-1'} />
      {rightSlot && <div className="mr-2 flex shrink-0 items-center">{rightSlot}</div>}
      <WindowControls />

      {menu && createPortal(
        <div ref={popup} role="menu" className={'fixed ' + panel} style={{ top: height, left: Math.max(0, Math.min(left, window.innerWidth - 292)) }}>
          {workbenchMode && menu === 'switch' && projects.items}
          {menu === 'add' && group ? <>
            {candidates.length > 6 && <input type="search" className="field mb-1 w-full" aria-label={topBar.filterRepos}
              placeholder={topBar.filterReposPlaceholder} value={filter} onChange={(e) => setFilter(e.target.value)} />}
            <button type="button" role="menuitem" className={item} onClick={() => void addFolder()}>{t.openLocalFolder}</button>
            {candidates.filter((r) => r.name.toLowerCase().includes(filter.trim().toLowerCase())).map((r) =>
              <button type="button" key={r.path} role="menuitem" className={item} title={r.path} onClick={() => assign(r.path, group.id)}>
                <span className="truncate">{r.name}</span>
                <span className="ml-auto max-w-[40%] truncate text-caption text-secondary-text">{groups.find((g) => g.id === r.groupId)?.name}</span>
              </button>)}
          </> : <>
            <div className="px-2 py-1 text-caption text-secondary-text">{menu === 'assign' ? t.assignWorkspace : t.workspaces}</div>
            {groups.map((g) => (
              <button key={g.id} type="button" role="menuitem" className={item} onClick={() => {
                if (menu === 'assign') return assign(path, g.id)
                close()
                leaveView(() => void openWorkspace(g.id).then((opened) => { if (!opened) setManager(g.id) }))
              }}>
                <WorkspaceDot color={g.color} /><span className="truncate">{g.name}</span>
                {group?.id === g.id && <Check size={13} />}
                <span className="ml-auto tabular-nums text-secondary-text">{g.repoOrder.length}</span>
              </button>
            ))}
            {!group && menu === 'switch' && <button type="button" role="menuitem" className={item}
              onClick={() => { setMenu('assign'); requestAnimationFrame(() => popup.current?.querySelector<HTMLElement>('[role=menuitem]')?.focus()) }}>{t.assignWorkspace}</button>}
            <div className="my-1 h-px bg-default-border" />
            <button type="button" role="menuitem" className={item} onClick={async () => {
              close()
              const id = await createWorkspace()
              if (id && menu === 'assign') await moveRepoToGroup(path, id)
              setManager(id)
            }}><Plus size={14} />{t.newFolder}…</button>
            <button type="button" role="menuitem" className={item} onClick={() => { close(); setManager(group?.id ?? '') }}>
              <Settings2 size={14} />{t.manageWorkspaces}…
            </button>
          </>}
        </div>, document.body
      )}
      {context && <Menu.Root open onOpenChange={(open) => { if (!open) setContext(null) }}>
        <Menu.Trigger aria-hidden tabIndex={-1} className="fixed size-px" style={{ left: context.x, top: context.y }} />
        <Menu.Portal>
          <Menu.Content align="start" collisionPadding={6} className={panel}>
            {!context.repo.missing && context.repo.path !== path && <Menu.Item className={item}
              onSelect={() => leaveView(() => void openRepository(context.repo.path))}>{t.openRepository}</Menu.Item>}
            <Menu.Item className={item} disabled={context.repo.missing}
              onSelect={() => void window.api.shell.showItemInFolder(context.repo.path, '.').catch(report)}>{ui.showInExplorer}</Menu.Item>
            <Menu.Separator className="my-1 h-px bg-default-border" />
            <Menu.Label className="px-2 text-caption text-secondary-text">{t.moveToFolder}</Menu.Label>
            {groups.filter((g) => g.id !== group?.id).map((g) => <Menu.Item key={g.id} className={item}
              onSelect={() => assign(context.repo.path, g.id)}><WorkspaceDot color={g.color} /><span className="truncate">{g.name}</span></Menu.Item>)}
            {group && <Menu.Item className={item} onSelect={() => assign(context.repo.path, null)}>{t.removeWorkspaceRepo}</Menu.Item>}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>}
      {workbenchMode && projects.dialogs}
      {manager !== null && <WorkspaceManagerDialog initialId={manager} close={() => setManager(null)} />}
    </div>
  )
}
