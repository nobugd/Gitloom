import { useState } from 'react'
import { ExternalLink } from 'lucide-react'
import { apiProviderOptions } from '../../lib/ai/providerOptions'
import { useLocale, useT } from '../../lib/i18n'
import { hostingMessages } from '../../lib/projectHostingMessages'
import { resolveHosting, safeCommitUrl, safeProjectUrl, safeToolUrl } from '../../lib/projectHosting'
import { destination, saveProjectPreferences, serviceModules, useProjectHosting, type OptionalModule, type Project, type ProjectPreferences } from '../../store/projectHostingStore'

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
  const field = 'field mt-1 w-full min-w-0 text-caption'
  return (
    <section className="flex flex-col gap-2.5">
      <h2 className="settings-heading">{t.title}</h2>
      <div className="settings-group text-caption text-secondary-text">
        <div className="flex flex-col gap-3 p-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="truncate font-medium text-primary-text" title={path}>{path}</span>
            {preview.webUrl && <a href={preview.webUrl} target="_blank" rel="noreferrer" title={t.open} className="ml-auto inline-flex min-w-0 items-center gap-1 text-command-blue">
              <span className="truncate">{preview.host}</span><ExternalLink size={12} className="shrink-0" />
            </a>}
          </div>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3">
            <label>{t.platform}
              <select className={field} value={draft.provider} onChange={(e) => update({ provider: e.target.value as ProjectPreferences['provider'] })}>
                <option value="auto">{t.auto} · {detected === 'github' ? 'GitHub' : detected === 'gitlab' ? 'GitLab' : 'Git'}</option>
                <option value="gitlab">GitLab</option><option value="github">GitHub / Enterprise</option><option value="git">{t.git}</option>
              </select>
            </label>
            <label>{t.project}<input className={field} value={draft.webUrl} placeholder={project.originWebUrl ?? 'https://git.example.org/team/repo'} onChange={(e) => update({ webUrl: e.target.value.trim() })} /></label>
          </div>
          <fieldset className="flex flex-wrap gap-x-4 gap-y-2">
            <legend className="mb-1.5">{t.modules}</legend>
            {modules.filter((id) => destination(available, id)).map((id) => (
              <label key={id} className="inline-flex items-center gap-1.5">
                <input type="checkbox" checked={!draft.hidden.includes(id)} onChange={(e) => update({ hidden: e.target.checked ? draft.hidden.filter((item) => item !== id) : [...draft.hidden, id] })} />
                {labels[id]}
              </label>
            ))}
          </fieldset>
          <details>
            <summary className="cursor-pointer text-primary-text">{t.custom}</summary>
            <p className="mt-2 text-tertiary-text">{t.linkHint}</p>
            {serviceModules.map((id) => <label key={id} className="mt-2 block">{labels[id]}
              <input className={field} placeholder="https://" value={draft.links[id] ?? ''} onChange={(e) => update({ links: { ...draft.links, [id]: e.target.value.trim() } })} />
            </label>)}
            <label className="mt-2 block">{t.commit}<input className={field} placeholder="https://git.example.org/team/repo/commit/{sha}" value={draft.commitUrl} onChange={(e) => update({ commitUrl: e.target.value.trim() })} /></label>
          </details>
        </div>
        <div className="p-3">
          <label>{t.ai}
            <select className={field} value={draft.commitAi} onChange={(e) => update({ commitAi: e.target.value as ProjectPreferences['commitAi'] })}>
              <option value="">{t.inherit}</option>
              {apiProviderOptions(messages.aiSettings).map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <p className="mt-1 text-tertiary-text">{t.hint}</p>
          <div className="mt-2 flex items-center justify-end gap-2">
            {invalid || status === 'failed' ? <span role="alert" className="text-danger-red">{invalid ? t.invalid : t.failed}</span> : status === 'saved' && <span role="status">{t.saved}</span>}
            <button type="button" className="btn-primary" disabled={!!invalid || draft === project.preferences} onClick={async () => {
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
