import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Palette, Pipette, Plus, Search, Trash2, X } from 'lucide-react'
import type { RepoGroup } from '../../../shared/git'
import { useT } from '../lib/i18n'
import { useFocusTrap } from '../lib/useFocusTrap'
import {
  CUSTOM_WORKSPACE_COLORS,
  isCustomWorkspaceColor,
  normalizeWorkspaceColor,
  orderedGroupRepos,
  WORKSPACE_COLORS,
  workspaceColorVar
} from '../lib/workspaces'
import { createWorkspace, useRepoStore } from '../store/repoStore'
import ConfirmDialog from './ConfirmDialog'
import WorkspaceDot from './WorkspaceDot'

type Close = { close: () => void }

const validHex = (value: string): boolean => /^#[0-9a-f]{6}$/i.test(value.trim())

export function DeleteWorkspaceDialog({ group, close }: Close & { group: RepoGroup }): JSX.Element {
  const t = useT().initial
  const remove = useRepoStore((s) => s.deleteRepoGroup)
  return <ConfirmDialog open danger title={t.deleteFolderTitle(group.name)} message={t.deleteFolderMessage}
    confirmLabel={t.deleteFolderConfirm} onCancel={close} onConfirm={() => { close(); void remove(group.id) }} />
}

export default function WorkspaceManagerDialog({ initialId, close }: Close & { initialId: string }): JSX.Element {
  const { initial: t, common, ui, topBar } = useT()
  const groups = useRepoStore((s) => s.repoGroups)
  const repos = useRepoStore((s) => s.recentRepos)
  const update = useRepoStore((s) => s.updateRepoGroup)
  const setMembers = useRepoStore((s) => s.setRepoGroupRepos)
  const [selected, select] = useState(initialId)
  const [filter, setFilter] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [saving, setSaving] = useState(false)
  const [customOpen, setCustomOpen] = useState(false)
  const [hexDraft, setHexDraft] = useState('')
  const panel = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLInputElement>(null)
  useFocusTrap(panel, !deleting, { onEscape: close, initialFocusRef: name })
  const group = groups.find((g) => g.id === selected) ?? groups[0]
  const needle = filter.trim().toLowerCase()
  const filteredRepos = repos.filter((r) => (r.name + ' ' + r.path).toLowerCase().includes(needle))
  const memberCount = group ? orderedGroupRepos(group, repos).length : 0
  const customActive = isCustomWorkspaceColor(group?.color)
  const currentHex = customActive ? normalizeWorkspaceColor(group?.color) ?? '#7aaef7' : '#7aaef7'
  const previewHex = validHex(hexDraft) ? normalizeWorkspaceColor(hexDraft) ?? currentHex : currentHex

  // 勾选只追加新成员，取消勾选保留其余标签顺序。等待整组写入返回后再接受下一次修改。
  async function toggle(path: string, checked: boolean): Promise<void> {
    if (!group) return
    const paths = orderedGroupRepos(group, repos).map((r) => r.path)
    setSaving(true)
    try {
      await setMembers(group.id, checked ? [...paths, path] : paths.filter((p) => p !== path))
    } finally {
      setSaving(false)
    }
  }

  function saveName(input: HTMLInputElement): void {
    if (!group) return
    input.value = input.value.trim() || group.name
    if (input.value !== group.name) void update(group.id, { name: input.value })
  }

  function applyColor(color: string | null): void {
    if (!group) return
    void update(group.id, { color })
  }

  function openCustom(): void {
    if (customOpen) {
      setCustomOpen(false)
      return
    }
    setHexDraft(currentHex)
    setCustomOpen(true)
  }

  function applyHex(): void {
    const picked = normalizeWorkspaceColor(hexDraft)
    if (!picked || !picked.startsWith('#')) return
    setHexDraft(picked)
    applyColor(picked)
  }

  function pickGroup(id: string): void {
    select(id)
    setCustomOpen(false)
    setHexDraft('')
  }

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-modal-scrim p-4 backdrop-blur-[2px]">
      <div ref={panel} role="dialog" aria-modal="true" aria-label={t.manageWorkspaces}
        className="flex h-[min(86vh,640px)] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-default-border bg-obsidian-panel text-primary-text shadow-floating">
        <header className="flex shrink-0 items-center gap-3 border-b border-default-border px-5 py-3.5">
          <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-default-border bg-coal-raised text-command-blue">
            <Palette size={15} aria-hidden />
          </span>
          <h2 className="min-w-0 flex-1 truncate text-title font-semibold">{t.manageWorkspaces}</h2>
          <span className="rounded-pill border border-default-border bg-coal-raised px-2 py-0.5 text-meta tabular-nums text-tertiary-text">
            {groups.length}
          </span>
          <button type="button" className="rounded-md p-1.5 text-secondary-text transition-colors hover:bg-hover-overlay hover:text-primary-text"
            aria-label={common.close} onClick={close}><X size={16} /></button>
        </header>

        <div className="grid min-h-0 flex-1 sm:grid-cols-[14rem_minmax(0,1fr)]">
          <aside className="flex min-h-0 flex-col border-b border-default-border bg-midnight-base/45 p-3 sm:border-b-0 sm:border-r">
            <button type="button"
              className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-default-border bg-obsidian-panel/60 text-caption font-medium text-secondary-text transition-colors hover:border-command-blue/45 hover:bg-hover-overlay hover:text-primary-text"
              onClick={async () => {
                const id = await createWorkspace()
                if (id) {
                  pickGroup(id)
                  setFilter('')
                  requestAnimationFrame(() => name.current?.select())
                }
              }}><Plus size={14} aria-hidden />{t.newFolder}</button>
            <div className="mt-3 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
              {groups.map((g) => {
                const active = g.id === group?.id
                return (
                  <button key={g.id} type="button" aria-pressed={active} onClick={() => pickGroup(g.id)}
                    className={`flex w-full items-center gap-2.5 rounded-lg border px-2.5 py-2 text-left text-body transition-colors ${
                      active
                        ? 'border-default-border bg-coal-raised text-primary-text shadow-[var(--shadow-raised)]'
                        : 'border-transparent text-secondary-text hover:bg-hover-overlay hover:text-primary-text'
                    }`}>
                    <WorkspaceDot color={g.color} />
                    <span className="min-w-0 flex-1 truncate">{g.name}</span>
                    <span className={`shrink-0 rounded-pill px-1.5 text-meta tabular-nums ${
                      active ? 'bg-primary-text/10 text-primary-text' : 'text-tertiary-text'
                    }`}>{g.repoOrder.length}</span>
                  </button>
                )
              })}
            </div>
          </aside>

          {group ? (
            <section className="flex min-h-0 min-w-0 flex-col">
              <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-4">
                <div className="flex gap-2">
                  <input key={group.id} ref={name} defaultValue={group.name} aria-label={ui.folderName}
                    className="field h-10 min-w-0 flex-1 text-body font-semibold"
                    onFocus={(e) => e.currentTarget.select()} onBlur={(e) => saveName(e.currentTarget)}
                    onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }} />
                  <button type="button" className="btn-secondary h-10 shrink-0 px-3.5" onClick={() => name.current?.blur()}>{common.save}</button>
                </div>

                <div className="space-y-2">
                  <div className="flex items-baseline gap-2">
                    <h3 className="text-label font-semibold uppercase tracking-wide text-tertiary-text">{t.workspaceColor}</h3>
                    {customActive && <code className="font-mono text-meta text-tertiary-text">{normalizeWorkspaceColor(group.color)}</code>}
                  </div>
                  <p className="text-caption text-tertiary-text">{t.workspaceColorHint}</p>
                  <div className="rounded-xl border border-default-border bg-midnight-base/50 p-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {WORKSPACE_COLORS.map((color, i) => {
                        const active = group.color === color
                        const label = t.workspaceColor + ' ' + (i + 1)
                        return (
                          <button key={color} type="button" title={label} aria-label={label} aria-pressed={active}
                            className={`grid size-7 place-items-center rounded-full border transition-transform hover:scale-110 ${
                              active
                                ? 'border-transparent ring-2 ring-command-blue ring-offset-2 ring-offset-obsidian-panel'
                                : 'border-default-border'
                            }`}
                            style={{ backgroundColor: workspaceColorVar(color) ?? undefined }}
                            onClick={() => { setCustomOpen(false); applyColor(color) }}>
                            {active && <span className="grid size-4 place-items-center rounded-full bg-obsidian-panel/90 text-primary-text"><Check size={10} strokeWidth={3} /></span>}
                          </button>
                        )
                      })}
                      <button type="button" title={t.customColor} aria-label={t.customColor} aria-pressed={customOpen || customActive}
                        className={`relative grid size-7 place-items-center rounded-full border transition-transform hover:scale-110 ${
                          customActive || customOpen
                            ? 'border-transparent ring-2 ring-command-blue ring-offset-2 ring-offset-obsidian-panel'
                            : 'border-default-border'
                        }`}
                        style={customActive
                          ? { backgroundColor: workspaceColorVar(group.color) ?? undefined }
                          : { background: 'conic-gradient(from 210deg, #ef4444, #eab308, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)' }}
                        onClick={openCustom}>
                        {customActive
                          ? <span className="grid size-4 place-items-center rounded-full bg-obsidian-panel/90 text-primary-text"><Check size={10} strokeWidth={3} /></span>
                          : <span className="grid size-4 place-items-center rounded-full bg-obsidian-panel/75 text-primary-text"><Pipette size={10} /></span>}
                      </button>
                      <span className="mx-0.5 h-5 w-px bg-default-border" aria-hidden />
                      <button type="button" title={t.noColor} aria-label={t.noColor} aria-pressed={group.color === null}
                        className={`grid size-7 place-items-center rounded-full border border-dashed transition-colors ${
                          group.color === null
                            ? 'border-command-blue bg-command-blue-soft text-command-blue'
                            : 'border-default-border text-tertiary-text hover:bg-hover-overlay hover:text-secondary-text'
                        }`}
                        onClick={() => { setCustomOpen(false); applyColor(null) }}><X size={13} /></button>
                    </div>

                    {customOpen && (
                      <div className="mt-3 space-y-3 rounded-lg border border-default-border bg-obsidian-panel/75 p-3">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <label className="relative size-8 shrink-0 cursor-pointer overflow-hidden rounded-full border border-default-border shadow-[inset_0_0_0_2px_rgba(0,0,0,0.16)]"
                            style={{ backgroundColor: previewHex }} title={t.customColor}>
                            <input type="color" className="absolute inset-0 size-full cursor-pointer opacity-0"
                              aria-label={t.customColor} value={previewHex}
                              onChange={(e) => {
                                const picked = normalizeWorkspaceColor(e.target.value)
                                if (picked?.startsWith('#')) {
                                  setHexDraft(picked)
                                  applyColor(picked)
                                }
                              }} />
                          </label>
                          <span className="text-caption text-secondary-text">{t.customColor}</span>
                          <span className="ml-auto flex items-center gap-1.5">
                            <input type="text" value={hexDraft} aria-label={t.customColor} placeholder="#RRGGBB"
                              maxLength={7} spellCheck={false}
                              className="field h-8 w-[5.75rem] px-2 font-mono text-caption uppercase"
                              onChange={(e) => {
                                const next = e.target.value
                                setHexDraft(next.startsWith('#') || !next ? next : '#' + next)
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') applyHex()
                                if (e.key === 'Escape') setCustomOpen(false)
                              }} />
                            <button type="button" className="btn-secondary h-8 px-2.5 text-caption" disabled={!validHex(hexDraft)}
                              onClick={applyHex}>{common.save}</button>
                          </span>
                        </div>
                        <div className="grid grid-cols-8 gap-2">
                          {CUSTOM_WORKSPACE_COLORS.map((color) => {
                            const active = normalizeWorkspaceColor(group.color) === color
                            return (
                              <button key={color} type="button" title={color} aria-label={color} aria-pressed={active}
                                className={`relative grid aspect-square place-items-center rounded-full border transition-transform hover:scale-110 ${
                                  active
                                    ? 'border-transparent ring-2 ring-command-blue ring-offset-2 ring-offset-obsidian-panel'
                                    : 'border-default-border'
                                }`}
                                style={{ backgroundColor: color }}
                                onClick={() => { setHexDraft(color); applyColor(color) }}>
                                {active && <span className="grid size-4 place-items-center rounded-full bg-obsidian-panel/90 text-primary-text"><Check size={10} strokeWidth={3} /></span>}
                              </button>
                            )
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-label font-semibold uppercase tracking-wide text-tertiary-text">{t.repositories}</h3>
                    <span className="rounded-pill border border-default-border bg-coal-raised px-1.5 text-meta leading-4 tabular-nums text-tertiary-text">
                      {memberCount}
                    </span>
                  </div>
                  <label className="relative flex items-center">
                    <Search size={13} className="pointer-events-none absolute left-2.5 text-tertiary-text" aria-hidden />
                    <input type="search" className="field h-9 w-full py-0 pl-8 text-caption"
                      placeholder={topBar.filterReposPlaceholder} aria-label={topBar.filterRepos}
                      value={filter} onChange={(e) => setFilter(e.target.value)} />
                  </label>
                  <div className="flex flex-col gap-1">
                    {filteredRepos.length === 0 ? (
                      <p className="rounded-lg border border-dashed border-default-border px-3 py-5 text-center text-caption text-tertiary-text">
                        {needle ? t.noMatches(filter.trim()) : t.emptyBody}
                      </p>
                    ) : filteredRepos.map((repo) => {
                      const checked = repo.groupId === group.id
                      const other = !checked && groups.find((g) => g.id === repo.groupId)
                      return (
                        <label key={repo.path}
                          className={`flex items-center gap-3 rounded-lg border px-2.5 py-2 transition-colors ${
                            checked
                              ? 'border-command-blue/25 bg-command-blue-soft/30'
                              : 'border-transparent hover:bg-hover-overlay'
                          }`}>
                          <input type="checkbox" className="size-4 shrink-0 accent-[var(--color-command-blue)]"
                            checked={checked} disabled={saving} onChange={(e) => void toggle(repo.path, e.target.checked)} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-body font-medium text-primary-text">{repo.name}</span>
                            <span className="block truncate text-meta text-tertiary-text" title={repo.path}>{repo.path}</span>
                          </span>
                          {other && <span className="max-w-[35%] truncate rounded-pill border border-default-border bg-coal-raised px-2 py-0.5 text-meta text-secondary-text">{other.name}</span>}
                        </label>
                      )
                    })}
                  </div>
                </div>
              </div>

              <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-default-border px-5 py-3">
                <button type="button"
                  className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-caption text-danger-red transition-colors hover:bg-danger-red-soft"
                  onClick={() => setDeleting(true)}><Trash2 size={13} aria-hidden />{t.deleteFolderConfirm}</button>
                <button type="button" className="btn-secondary h-8 px-3 text-caption" onClick={close}>{common.close}</button>
              </footer>
            </section>
          ) : (
            <div className="grid min-h-0 place-items-center p-8 text-center text-caption text-tertiary-text">{t.createFolderFirst}</div>
          )}
        </div>
        {deleting && group && <DeleteWorkspaceDialog group={group} close={() => setDeleting(false)} />}
      </div>
    </div>, document.body
  )
}
