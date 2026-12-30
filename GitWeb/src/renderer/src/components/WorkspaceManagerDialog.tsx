import { useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, Plus, X } from 'lucide-react'
import type { RepoGroup } from '../../../shared/git'
import { useT } from '../lib/i18n'
import { useFocusTrap } from '../lib/useFocusTrap'
import { orderedGroupRepos, WORKSPACE_COLORS, workspaceColorVar } from '../lib/workspaces'
import { createWorkspace, useRepoStore } from '../store/repoStore'
import ConfirmDialog from './ConfirmDialog'
import WorkspaceDot from './WorkspaceDot'

type Close = { close: () => void }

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
  const panel = useRef<HTMLDivElement>(null)
  const name = useRef<HTMLInputElement>(null)
  useFocusTrap(panel, !deleting, { onEscape: close, initialFocusRef: name })
  const group = groups.find((g) => g.id === selected) ?? groups[0]
  const needle = filter.trim().toLowerCase()

  // 勾选只追加新成员，取消勾选保留其余标签顺序。等待整组写入返回后再接受下一次修改。
  async function toggle(path: string, checked: boolean): Promise<void> {
    const paths = orderedGroupRepos(group, repos).map((r) => r.path)
    setSaving(true)
    try {
      await setMembers(group.id, checked ? [...paths, path] : paths.filter((p) => p !== path))
    } finally {
      setSaving(false)
    }
  }

  function saveName(input: HTMLInputElement): void {
    input.value = input.value.trim() || group.name
    if (input.value !== group.name) void update(group.id, { name: input.value })
  }

  return createPortal(
    <div className="fixed inset-0 z-50 grid place-items-center bg-modal-scrim p-4">
      <div ref={panel} role="dialog" aria-modal="true" aria-label={t.manageWorkspaces}
        className="max-h-[90vh] w-full max-w-2xl overflow-auto rounded-xl border border-default-border bg-obsidian-panel text-primary-text shadow-floating">
        <header className="flex items-center justify-between border-b border-default-border px-4 py-3">
          <h2 className="text-title font-semibold">{t.manageWorkspaces}</h2>
          <button type="button" className="rounded p-1 hover:bg-hover-overlay" aria-label={common.close} onClick={close}><X size={16} /></button>
        </header>
        <div className="grid sm:grid-cols-[13rem_minmax(0,1fr)]">
          <div className="max-h-44 overflow-auto bg-midnight-base p-2 sm:max-h-[62vh]">
            <button type="button" className="btn-secondary mb-2 w-full gap-1" onClick={async () => {
              const id = await createWorkspace()
              if (id) {
                select(id)
                setFilter('')
                requestAnimationFrame(() => name.current?.select())
              }
            }}><Plus size={14} />{t.newFolder}</button>
            {groups.map((g) => (
              <button key={g.id} type="button" aria-pressed={g.id === group.id} onClick={() => select(g.id)}
                className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-body hover:bg-hover-overlay aria-pressed:bg-coal-raised">
                <WorkspaceDot color={g.color} /><span className="truncate">{g.name}</span>
                <span className="ml-auto text-caption tabular-nums text-secondary-text">{g.repoOrder.length}</span>
              </button>
            ))}
          </div>
          {group && <div className="min-w-0 space-y-3 p-4">
            <div className="flex gap-2">
              <input key={group.id} ref={name} defaultValue={group.name} aria-label={ui.folderName} className="field min-w-0 flex-1"
                onFocus={(e) => e.currentTarget.select()} onBlur={(e) => saveName(e.currentTarget)}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) e.currentTarget.blur() }} />
              <button type="button" className="btn-secondary" onClick={() => name.current?.blur()}>{common.save}</button>
            </div>
            <div className="flex flex-wrap gap-2">
              {[...WORKSPACE_COLORS, null].map((color, i) => {
                const label = color ? t.workspaceColor + ' ' + (i + 1) : t.noColor
                return <button key={label} type="button" title={label} aria-label={label} aria-pressed={group.color === color}
                  className="grid size-6 place-items-center rounded-full border border-default-border aria-pressed:ring-2 aria-pressed:ring-command-blue aria-pressed:ring-offset-1"
                  style={{ backgroundColor: workspaceColorVar(color) ?? undefined }} onClick={() => void update(group.id, { color })}>
                  {group.color === color ? <Check size={15} className="rounded-full bg-obsidian-panel" /> : !color && <X size={13} />}
                </button>
              })}
            </div>
            <input type="search" className="field w-full" placeholder={topBar.filterReposPlaceholder} aria-label={topBar.filterRepos}
              value={filter} onChange={(e) => setFilter(e.target.value)} />
            <div className="max-h-[32vh] overflow-auto">
              {repos.filter((r) => (r.name + ' ' + r.path).toLowerCase().includes(needle)).map((repo) => {
                const checked = repo.groupId === group.id
                const other = !checked && groups.find((g) => g.id === repo.groupId)
                return <label key={repo.path} className="flex items-center gap-2 rounded px-1 py-1.5 hover:bg-hover-overlay">
                  <input type="checkbox" checked={checked} disabled={saving} onChange={(e) => void toggle(repo.path, e.target.checked)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-body">{repo.name}</span>
                    <span className="block truncate text-caption text-tertiary-text" title={repo.path}>{repo.path}</span>
                  </span>
                  {other && <span className="max-w-[35%] truncate rounded bg-coal-raised px-1 text-caption text-secondary-text">{other.name}</span>}
                </label>
              })}
            </div>
            <button type="button" className="rounded px-2 py-1 text-body text-danger-red hover:bg-danger-red-soft"
              onClick={() => setDeleting(true)}>{t.deleteFolderConfirm}</button>
            {deleting && <DeleteWorkspaceDialog group={group} close={() => setDeleting(false)} />}
          </div>}
        </div>
      </div>
    </div>, document.body
  )
}
