import { useState } from 'react'
import { Check, ExternalLink, FolderGit2 } from 'lucide-react'
import { apiProviderOptions } from '../../lib/ai/providerOptions'
import { useLocale, useT } from '../../lib/i18n'
import { hostingMessages } from '../../lib/projectHostingMessages'
import { resolveHosting, safeCommitUrl, safeProjectUrl, safeToolUrl } from '../../lib/projectHosting'
import { destination, saveProjectPreferences, serviceModules, useProjectHosting, type OptionalModule, type Project, type ProjectPreferences } from '../../store/projectHostingStore'
import Combobox from '../Combobox'

export default function ProjectHostingSettings(): JSX.Element | null {
  const project = useProjectHosting()
  return project.path ? <ProjectForm key={project.path} project={project} path={project.path} /> : null
}

function ProjectForm({ project, path }: { project: Project; path: string }): JSX.Element {
  const t = hostingMessages[useLocale()]
  const messages = useT()
  const [draft, setDraft] = useState(project.preferences)
  const [status, setStatus] = useState<'saved' | 'failed' | null>(null)
  const update = (patch: Partial<ProjectPreferences>): void => {
    setStatus(null)
    setDraft({ ...draft, ...patch })
  }
  const preview = resolveHosting(project.originWebUrl, draft.provider, draft.webUrl)
  const detected = resolveHosting(project.originWebUrl, 'auto', draft.webUrl).provider
  const labels = { ...messages.topBar.tabs, messages: messages.inbox.title,
    ...(preview.provider !== 'github' && { pullRequests: t.review, actions: t.ci, collaborators: t.members }) }
  const modules: OptionalModule[] = [...serviceModules, 'messages', 'dashboard']
  const available = { ...project, ...preview, preferences: { ...draft, hidden: [] } }
  const invalid = (draft.webUrl && !safeProjectUrl(draft.webUrl)) || (draft.commitUrl && !safeCommitUrl(draft.commitUrl)) ||
    serviceModules.some((id) => draft.links[id] && !safeToolUrl(draft.links[id]))
  const field = 'field w-full min-w-0 text-caption'
  const repoName = path.replace(/[\\/]+$/, '').split(/[\\/]/).pop() ?? path
  return (
    <section className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2">
        <h2 className="settings-heading">{t.title}</h2>
        <span className="truncate rounded-pill border border-default-border bg-coal-raised px-2 py-0.5 font-mono text-label text-secondary-text" title={path}>
          {repoName}
        </span>
      </div>
      <div className="settings-group text-caption text-secondary-text">
        <div className="settings-row flex flex-col gap-3.5">
          <div className="flex min-w-0 items-center gap-2">
            <FolderGit2 size={14} className="shrink-0 text-tertiary-text" aria-hidden />
            <span className="truncate font-mono text-label text-tertiary-text" title={path}>{path}</span>
            {preview.webUrl && (
              <a
                href={preview.webUrl}
                target="_blank"
                rel="noreferrer"
                title={t.open}
                className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-pill border border-default-border bg-coal-raised px-2 py-0.5 text-label text-command-blue transition-colors hover:border-command-blue/40"
              >
                <span className="max-w-[180px] truncate">{preview.host}</span>
                <ExternalLink size={11} className="shrink-0" aria-hidden />
              </a>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <span>{t.platform}</span>
              <Combobox
                searchable={false}
                ariaLabel={t.platform}
                value={draft.provider}
                onChange={(next) => update({ provider: next as ProjectPreferences['provider'] })}
                triggerClassName="h-[34px] text-caption"
                options={[
                  { value: 'auto', label: `${t.auto} · ${detected === 'github' ? 'GitHub' : detected === 'gitlab' ? 'GitLab' : 'Git'}` },
                  { value: 'gitlab', label: 'GitLab' },
                  { value: 'github', label: 'GitHub / Enterprise' },
                  { value: 'git', label: t.git }
                ]}
              />
            </div>
            <label className="flex flex-col gap-1.5">
              {t.project}
              <input className={field} value={draft.webUrl} placeholder={project.originWebUrl ?? 'https://git.example.org/team/repo'} onChange={(e) => update({ webUrl: e.target.value.trim() })} />
            </label>
          </div>
          <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
            <legend className="mb-1.5 font-medium text-primary-text">{t.modules}</legend>
            {modules.filter((id) => destination(available, id)).map((id) => (
              <label key={id} className="inline-flex cursor-pointer items-center gap-1.5 text-primary-text">
                <input type="checkbox" checked={!draft.hidden.includes(id)} onChange={(e) => update({ hidden: e.target.checked ? draft.hidden.filter((item) => item !== id) : [...draft.hidden, id] })} />
                {labels[id]}
              </label>
            ))}
          </fieldset>
          <details className="rounded-md border border-default-border/80 bg-midnight-base/45 px-3 py-2">
            <summary className="cursor-pointer font-medium text-primary-text">{t.custom}</summary>
            <p className="mt-2 text-tertiary-text">{t.linkHint}</p>
            <div className="mt-2.5 flex flex-col gap-2.5">
              {serviceModules.map((id) => (
                <label key={id} className="flex flex-col gap-1">
                  {labels[id]}
                  <input className={field} placeholder="https://" value={draft.links[id] ?? ''} onChange={(e) => update({ links: { ...draft.links, [id]: e.target.value.trim() } })} />
                </label>
              ))}
              <label className="flex flex-col gap-1">
                {t.commit}
                <input className={field} placeholder="https://git.example.org/team/repo/commit/{sha}" value={draft.commitUrl} onChange={(e) => update({ commitUrl: e.target.value.trim() })} />
              </label>
            </div>
          </details>
        </div>
        <div className="settings-row flex flex-col gap-2.5">
          <div className="flex flex-col gap-1.5">
            <span className="font-medium text-primary-text">{t.ai}</span>
            <Combobox
              searchable={false}
              ariaLabel={t.ai}
              value={draft.commitAi}
              onChange={(next) => update({ commitAi: next as ProjectPreferences['commitAi'] })}
              triggerClassName="h-[34px] text-caption"
              options={[{ value: '', label: t.inherit }, ...apiProviderOptions(messages.aiSettings)]}
            />
          </div>
          <p className="text-tertiary-text">{t.hint}</p>
          <div className="mt-1 flex items-center justify-end gap-3">
            {invalid || status === 'failed' ? (
              <span role="alert" className="text-danger-red">{invalid ? t.invalid : t.failed}</span>
            ) : status === 'saved' ? (
              <span role="status" className="flex items-center gap-1 text-success-green">
                <Check size={13} aria-hidden /> {t.saved}
              </span>
            ) : null}
            <button type="button" className="btn-primary h-8 px-3" disabled={!!invalid || draft === project.preferences} onClick={async () => {
              try {
                await saveProjectPreferences(path, draft)
                setStatus('saved')
              } catch {
                setStatus('failed')
              }
            }}>{messages.common.save}</button>
          </div>
        </div>
      </div>
    </section>
  )
}
