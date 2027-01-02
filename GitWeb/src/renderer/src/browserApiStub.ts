import { orderedGroupRepos, workspaceColorVar } from './lib/workspaces'
/**
 * Browser-only preview stub. Installed only when Electron preload did not
 * expose `window.api` — so Electron builds are untouched.
 *
 * Seeds a demo repo + configured AI model so the shell and AiChatView can
 * be visually validated in a regular browser.
 */
import type { Api } from '../../preload/index.d'
import {
  DEFAULT_INVESTIGATION_CONCURRENCY,
  DEFAULT_INVESTIGATION_CONTEXT_TOKENS,
  DEFAULT_MAX_DIFF_CHARS,
  SYSTEM_SAMPLING,
  type AiSettings
} from '../../shared/ai'
import { DEFAULT_APP_SETTINGS, type AppSettings } from '../../shared/settings'
import type { GitIdentityValues, IdentityProfile, RepoIdentity } from '../../shared/identity'
import type { AiActionEntry } from '../../shared/aiActionLog'
import { sortChecks, type DiagnosticCheck } from '../../shared/diagnostics'
import { resolveLocale } from '../../shared/i18n/locales'
import type {
  BranchInfo,
  CommitFile,
  CommitSummary,
  FileBlame,
  GitResult,
  GraphCommit,
  RecentReposData,
  RecentRepository,
  RepoGroup,
  RepoStatus,
  RepoUpdateStatus,
  SwitchBranchResult,
  WorktreeInfo
} from '../../shared/git'
import type { UpdateStatus } from '../../shared/updates'

const DEMO_PATH = 'C:\\Demo\\Gitloom'

const AI_DEFAULTS: AiSettings = {
  activeProvider: 'ollama',
  keyProvider: 'ollama',
  samplingMode: 'system',
  userSampling: SYSTEM_SAMPLING,
  maxDiffChars: DEFAULT_MAX_DIFF_CHARS,
  investigationConcurrency: DEFAULT_INVESTIGATION_CONCURRENCY,
  investigationContextTokens: DEFAULT_INVESTIGATION_CONTEXT_TOKENS,
  reasoningEffort: 'off',
  providers: {
    openai: { model: '', apiBaseUrl: '' },
    claude: { model: '', apiBaseUrl: '' },
    openrouter: { model: '', apiBaseUrl: '' },
    ollama: { model: 'llama3.2', apiBaseUrl: 'http://localhost:11434/v1' },
    lmstudio: { model: '', apiBaseUrl: 'http://localhost:1234/v1' },
    magpie: { model: '', apiBaseUrl: 'http://127.0.0.1:3425/v1' },
    local: { model: '', apiBaseUrl: '' },
    'claude-code': { model: '', apiBaseUrl: '' },
    codex: { model: '', apiBaseUrl: '' },
    opencode: { model: '', apiBaseUrl: '' },
    cursor: { model: '', apiBaseUrl: '' },
    copilot: { model: '', apiBaseUrl: '' },
    antigravity: { model: '', apiBaseUrl: '' },
    omp: { model: '', apiBaseUrl: '' },
    pi: { model: '', apiBaseUrl: '' }
  }
}

let appSettings: AppSettings = {
  ...DEFAULT_APP_SETTINGS,
  language: 'zh-CN',
  colorScheme: 'dark',
  lastRepositoryPath: DEMO_PATH,
  cloneBaseFolders: ['C:\\Demo']
}

let aiSettings: AiSettings = structuredClone(AI_DEFAULTS)
const secrets = new Map<string, string>()
const GITHUB_UNAVAILABLE = 'O GitHub não está disponível no preview de browser.'

const DEMO_USERS = [
  { login: 'demo-dev', name: 'Demo Dev', avatarUrl: '' },
  { login: 'ana-souza', name: 'Ana Souza', avatarUrl: '' },
  { login: 'anabeatriz', name: null, avatarUrl: '' }
]

function demoGithub(): boolean {
  try {
    return localStorage.getItem('demoGithub') === '1'
  } catch {
    return false
  }
}

const DEMO_USER = { login: 'demo-dev', name: 'Demo Dev', avatarUrl: 'https://github.com/github.png' }

// localStorage.demoCollaborators picks which situation the Collaborators screen
// is designed against: 'org' | 'readOnly' | 'noAccess' | 'denied' (default: a
// personal repository administered by the demo user).
function demoCollaboratorVariant(): string | null {
  try {
    return localStorage.getItem('demoCollaborators')
  } catch {
    return null
  }
}

let demoReceivedInvitations = [
  {
    id: 9001,
    repoFullName: 'ana-souza/financeiro',
    htmlUrl: 'https://github.com/ana-souza/financeiro/invitations',
    isPrivate: true,
    inviterLogin: 'ana-souza',
    inviterAvatarUrl: null,
    role: 'write',
    createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString()
  }
]

let demoNotifications = [
  {
    id: '1',
    kind: 'PullRequest',
    reason: 'review_requested',
    title: 'Corrige o cálculo de frete',
    repoFullName: 'demo/gitloom',
    htmlUrl: 'https://github.com/demo/gitloom/pull/42',
    updatedAt: new Date(Date.now() - 40 * 60 * 1000).toISOString()
  },
  {
    id: '2',
    kind: 'Issue',
    reason: 'mention',
    title: 'Erro ao abrir repositório grande',
    repoFullName: 'demo/gitloom',
    htmlUrl: 'https://github.com/demo/gitloom/issues/7',
    updatedAt: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString()
  }
]

let demoCollaborators = [
  { login: 'demo', avatarUrl: '', role: 'admin', direct: true },
  { login: 'demo-dev', avatarUrl: '', role: 'admin', direct: true },
  { login: 'dependabot', avatarUrl: '', role: 'triage', direct: false },
  { login: 'hubot', avatarUrl: '', role: 'maintain', direct: false },
  { login: 'monalisa', avatarUrl: '', role: 'read', direct: true },
  { login: 'octocat', avatarUrl: '', role: 'write', direct: true }
]

let demoInvitations = [
  { id: 2, login: 'torvalds', avatarUrl: null, role: 'write', createdAt: new Date(Date.now() - 3 * 3_600_000).toISOString(), expired: false },
  { id: 1, login: 'defunkt', avatarUrl: null, role: 'read', createdAt: new Date(Date.now() - 9 * 86_400_000).toISOString(), expired: true }
]

const hoursAgo = (h: number): string => new Date(Date.now() - h * 3600e3).toISOString()

const DEMO_PRS = [
  { number: 19, title: 'Redesenha o diálogo Clonar repositório', body: 'O clone aparece como uma **rota** do remoto até a pasta local.\n\n- Lista rica com dono, linguagem e data\n- Filtro por dono', state: 'open' as const, draft: false, merged: false, headRef: 'feature/redesenho-clonar', headSha: 'a1b2c3d', headOwner: 'demo', baseRef: 'feature/grafo-historico', mergeable: null, mergeableState: null, authorLogin: 'demo-dev', htmlUrl: 'https://github.com/demo/gitloom/pull/19', createdAt: hoursAgo(1) },
  { number: 18, title: 'Grafo do histórico, cards visuais no chat, autoria, tags e nova tela inicial', body: 'Grafo, autoria por linha, tags e uma tela inicial nova.', state: 'open' as const, draft: false, merged: false, headRef: 'feature/grafo-historico', headSha: 'b2c3d4e', headOwner: 'demo', baseRef: 'main', mergeable: null, mergeableState: null, authorLogin: 'demo-dev', htmlUrl: 'https://github.com/demo/gitloom/pull/18', createdAt: hoursAgo(5) },
  { number: 17, title: 'Corrige o tema escuro em alto contraste', body: null, state: 'open' as const, draft: false, merged: false, headRef: 'fix/alto-contraste', headSha: 'c3d4e5f', headOwner: 'demo', baseRef: 'main', mergeable: null, mergeableState: null, authorLogin: 'octocat', htmlUrl: 'https://github.com/demo/gitloom/pull/17', createdAt: hoursAgo(30) },
  { number: 16, title: 'Experimento: atalhos de teclado configuráveis', body: null, state: 'open' as const, draft: true, merged: false, headRef: 'exp/atalhos', headSha: 'd4e5f6a', headOwner: 'demo', baseRef: 'main', mergeable: null, mergeableState: null, authorLogin: 'hubot', htmlUrl: 'https://github.com/demo/gitloom/pull/16', createdAt: hoursAgo(80) },
  { number: 13, title: 'Bump undici from 7.29.1 to 7.30.1', body: null, state: 'closed' as const, draft: false, merged: true, headRef: 'dependabot/undici', headSha: 'e5f6a7b', headOwner: 'demo', baseRef: 'main', mergeable: null, mergeableState: null, authorLogin: 'dependabot', htmlUrl: 'https://github.com/demo/gitloom/pull/13', createdAt: hoursAgo(200) },
  { number: 11, title: 'Tentativa de cache no grafo', body: null, state: 'closed' as const, draft: false, merged: false, headRef: 'exp/cache', headSha: 'f6a7b8c', headOwner: 'demo', baseRef: 'main', mergeable: null, mergeableState: null, authorLogin: 'octocat', htmlUrl: 'https://github.com/demo/gitloom/pull/11', createdAt: hoursAgo(400) }
]

const DEMO_PR_FILES = [
  { filename: 'src/renderer/src/components/CloneModal.tsx', status: 'modified', additions: 590, deletions: 206, patch: '@@ -1,4 +1,6 @@ import\n-import { KeyRound } from \'lucide-react\'\n+import { ArrowDownToLine, KeyRound } from \'lucide-react\'\n+import { relativeTime } from \'../lib/relativeTime\'\n import Github from \'./icons/Github\'\n import { useRepoStore } from \'../store/repoStore\'' },
  { filename: 'src/renderer/src/styles/global.css', status: 'modified', additions: 242, deletions: 0, patch: '@@ -1520,3 +1520,8 @@\n }\n+\n+.clone-sheet {\n+  animation: clone-sheet-in 320ms;\n+}' },
  { filename: 'src/shared/i18n/messages/clone.ts', status: 'modified', additions: 66, deletions: 3, patch: '@@ -36,3 +36,5 @@\n-  baseFoldersAria: \'Pastas-base cadastradas\'\n+  baseFoldersAria: \'Pastas-base cadastradas\',\n+  subtitle: \'Traga um repositório para a sua bancada.\'' },
  { filename: 'src/shared/github.ts', status: 'modified', additions: 7, deletions: 0, patch: '@@ -15,3 +15,8 @@\n   private: boolean\n+  description?: string | null\n+  language?: string | null' },
  { filename: 'test/cloneRoute.test.ts', status: 'added', additions: 48, deletions: 0, patch: '@@ -0,0 +1,3 @@\n+import { describe } from \'vitest\'\n+\n+describe(\'route\', () => {})' }
]

const DEMO_PR_COMMENTS = [
  { id: 1, authorLogin: 'octocat', body: 'Ficou ótimo! Só uma dúvida: o selo **na bancada** compara só o nome da pasta?', createdAt: hoursAgo(0.8) },
  { id: 2, authorLogin: 'demo-dev', body: 'Isso, só o nome. Deixei anotado na descrição.', createdAt: hoursAgo(0.5) }
]

const demoStatus: RepoStatus = {
  branch: 'main',
  upstream: 'origin/main',
  ahead: 1,
  behind: 0,
  mergeInProgress: false,
  operation: null,
  entries: [
    { path: 'src/renderer/src/views/ChangesView.tsx', index: 'M', worktree: ' ' },
    { path: 'src/main/gitProcess.ts', index: ' ', worktree: 'M' },
    { path: 'README.md', index: ' ', worktree: 'M' }
  ]
}

// Realistic diffs for the Changes view, keyed by path. The demo repo keeps its
// content in memory, so these patches are the only source the diff pane reads.
const DEMO_DIFFS: Record<string, string> = {
  'src/renderer/src/views/ChangesView.tsx': `diff --git a/src/renderer/src/views/ChangesView.tsx b/src/renderer/src/views/ChangesView.tsx
index 8c1d4f2..4be9a17 100644
--- a/src/renderer/src/views/ChangesView.tsx
+++ b/src/renderer/src/views/ChangesView.tsx
@@ -112,10 +112,14 @@ function FileRow({ entry, selected, onSelect }: FileRowProps): JSX.Element {
   const status = statusLabel(entry)
   const staged = entry.index !== ' '
 
   return (
     <li className={\`file-row \${selected ? 'is-selected' : ''}\`}>
-      <StatusBadge status={entry.index} />
-      <span className="file-path">{entry.path}</span>
+      <StatusBadge status={status} staged={staged} />
+      <button type="button" className="flex min-w-0 flex-1 flex-col items-start" onClick={onSelect}>
+        <span className="file-path truncate">{entry.path}</span>
+        <span className="file-dir truncate text-tertiary-text">{dirname(entry.path)}</span>
+      </button>
+      <span className="ml-auto text-meta tabular-nums text-secondary-text">{status}</span>
     </li>
   )
 }
@@ -148,10 +148,19 @@ function ChangesView(): JSX.Element {
   const entries = status?.entries ?? []
   const staged = entries.filter((entry) => entry.index !== ' ')
   const unstaged = entries.filter((entry) => entry.worktree !== ' ')
+  const totals = useMemo(
+    () => ({
+      changed: entries.length,
+      staged: staged.length,
+      unstaged: unstaged.length
+    }),
+    [entries, staged.length, unstaged.length]
+  )
 
   return (
     <section className="changes-view">
       <header className="changes-header">
         <h1>{t.title}</h1>
-        <span className="changes-count">{entries.length}</span>
+        <span className="changes-count">{t.changedFiles(totals.changed)}</span>
+        <span className="changes-staged">{t.stagedCount(totals.staged)}</span>
       </header>
@@ -182,6 +182,12 @@ function ChangesView(): JSX.Element {
       <div className="changes-body">
         <FileList entries={staged} section="staged" />
         <FileList entries={unstaged} section="unstaged" />
+        <footer className="changes-footer">
+          <span>{t.footerHint}</span>
+          <button type="button" className="btn-secondary h-7" onClick={refresh}>
+            {t.refresh}
+          </button>
+        </footer>
       </div>
     </section>
   )`,
  'src/main/gitProcess.ts': `diff --git a/src/main/gitProcess.ts b/src/main/gitProcess.ts
index 2f4c8a1..c71e0b4 100644
--- a/src/main/gitProcess.ts
+++ b/src/main/gitProcess.ts
@@ -42,8 +42,19 @@ export async function runGit(cwd: string, args: string[], options: GitOptions = {}): Promise<GitResult> {
   const startedAt = Date.now()
   const child = spawn('git', args, { cwd, windowsHide: true })
 
-  const stdout = await collect(child.stdout)
-  const stderr = await collect(child.stderr)
+  let timer: NodeJS.Timeout | undefined
+  const timeout = new Promise<never>((_, reject) => {
+    timer = setTimeout(() => {
+      child.kill()
+      reject(new Error(\`git \${args[0]} timed out after \${options.timeoutMs ?? 15000}ms\`))
+    }, options.timeoutMs ?? 15000)
+  })
+
+  const [stdout, stderr] = await Promise.race([
+    Promise.all([collect(child.stdout), collect(child.stderr)]),
+    timeout
+  ])
+  clearTimeout(timer)
   const exitCode = await new Promise<number>((resolve) => child.on('close', resolve))
 
   return { exitCode, stdout, stderr, durationMs: Date.now() - startedAt }
@@ -86,5 +86,22 @@ export function describeGitError(result: GitResult): string {
   const first = result.stderr.split(/\\r?\\n/).find((line) => line.trim())
   if (!first) return \`git 退出码 \${result.exitCode}\`
-  if (/not a git repository/i.test(first)) return '当前文件夹不是 Git 仓库。'
+  if (/not a git repository/i.test(first)) return '当前文件夹不是 Git 仓库。'
+  if (/index\\.lock/.test(first)) return '另一个 Git 操作正在进行，请稍后重试。'
+  if (/permission denied|access is denied/i.test(first)) return '没有权限访问仓库文件，请检查文件权限。'
+  if (/could not read from remote repository/i.test(first)) return '无法连接远程仓库，请检查网络与凭据。'
   return first.replace(/^fatal:\\s*/i, '')
 }
+
+export async function withGitRetry<T>(task: () => Promise<T>, attempts = 3): Promise<T> {
+  let lastError: unknown
+  for (let i = 0; i < attempts; i++) {
+    try {
+      return await task()
+    } catch (error) {
+      lastError = error
+      if (!/index\\.lock|EAGAIN/.test(String(error))) throw error
+      await new Promise((resolve) => setTimeout(resolve, 120 * (i + 1)))
+    }
+  }
+  throw lastError
+}`,
  'README.md': `diff --git a/README.md b/README.md
index 3f2a1c4..9b7d2e1 100644
--- a/README.md
+++ b/README.md
@@ -1,5 +1,5 @@
 # Gitloom
 
-Gitloom 是 OpenGitDesktop 的独立分支，使用 GPL-2.0 许可。
+Gitloom 是 [OpenGitDesktop](https://github.com/CariSoftwareBR/OpenGitDesktop) 的独立开发分支，沿用 GPL-2.0 许可。
 首次打开默认使用简体中文，在设置中可以更换语言或跟随系统。
 应用独立保存仓库记录、设置和登录信息。当前版本未启用自动更新。`
}

// Another commit-sized patch for the History detail view (commit a1f3c90).
const DEMO_COMMIT_DIFFS: Record<string, string> = {
  'src/renderer/src/views/HistoryView.tsx': `diff --git a/src/renderer/src/views/HistoryView.tsx b/src/renderer/src/views/HistoryView.tsx
index 3c81f2a..d94b7e5 100644
--- a/src/renderer/src/views/HistoryView.tsx
+++ b/src/renderer/src/views/HistoryView.tsx
@@ -1,4 +1,5 @@
 import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
 import { useRepoStore } from '../store/repoStore'
+import { computeGraphLayout } from '../lib/commitGraph'
 import { useT } from '../lib/i18n'
 
@@ -46,7 +46,9 @@ export default function HistoryView(): JSX.Element {
   const { t } = useT().history
   const rows = useMemo(
     () => computeGraphLayout(commits),
-    [commits]
+    [commits, logScope]
   )
+  const lanes = rows.reduce((max, row) => Math.max(max, row.lane), 0) + 1
+  const firstRow = rows[0]
 
   return (
@@ -118,5 +118,11 @@ export default function HistoryView(): JSX.Element {
           {rows.map((row) => (
-            <li key={row.hash} className="history-row">
-              <span className="history-summary">{row.subject}</span>
+            <li key={row.hash} className="history-row" data-lane={row.lane}>
+              <CommitGraphCell row={row} width={24} />
+              <div className="min-w-0 flex-1">
+                <span className="history-summary truncate">{row.subject}</span>
+                <span className="history-meta">
+                  {row.author} · {row.shortHash} · {formatDate(row.date)}
+                </span>
+              </div>
             </li>
           ))}`,
  'src/renderer/src/lib/commitGraph.ts': `diff --git a/src/renderer/src/lib/commitGraph.ts b/src/renderer/src/lib/commitGraph.ts
new file mode 100644
index 0000000..f81a2d4
--- /dev/null
+++ b/src/renderer/src/lib/commitGraph.ts
@@ -0,0 +1,23 @@
+export interface GraphRow {
+  hash: string
+  lane: number
+  color: number
+  parents: string[]
+}
+
+export function computeGraphLayout(commits: GraphCommit[]): GraphRow[] {
+  let lanes: string[] = []
+  return commits.map((commit) => {
+    const lane = Math.max(0, lanes.indexOf(commit.hash))
+    const next = lanes.slice()
+    if (next.length === 0) next.push(commit.hash)
+    else next[lane] = commit.hash
+    if (commit.parents.length === 0) {
+      next.splice(lane, 1)
+    } else {
+      for (const parent of commit.parents) if (!next.includes(parent)) next.push(parent)
+    }
+    lanes = next
+    return { hash: commit.hash, lane, color: lane % 6, parents: commit.parents }
+  })
+}`,
  'README.md': `diff --git a/README.md b/README.md
index 3f2a1c4..9b7d2e1 100644
--- a/README.md
+++ b/README.md
@@ -1,5 +1,5 @@
 # Gitloom
 
-Gitloom 是 OpenGitDesktop 的独立分支，使用 GPL-2.0 许可。
+Gitloom 是 [OpenGitDesktop](https://github.com/CariSoftwareBR/OpenGitDesktop) 的独立开发分支，沿用 GPL-2.0 许可。
 首次打开默认使用简体中文，在设置中可以更换语言或跟随系统。
 应用独立保存仓库记录、设置和登录信息。当前版本未启用自动更新。`
}

// 补丁提供现有演示文件的两版内容，独立样例供项目浏览器与 Markdown 相对链接共用。
const demoText: Record<string, string> = {
  'src/app.ts': 'export const title = "Gitloom"\n',
  'docs/preview.md': '# Gitloom\n\n![分支](../assets/branch.svg)\n\n![提交](../assets/graph.png)\n\n[PDF 示例](./preview.pdf)\n',
  'assets/branch.svg': '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 120"><rect width="300" height="120" rx="16" fill="#102141"/><path d="M30 85H270M100 85Q130 85 145 35H245" fill="none" stroke="#55e0b7" stroke-width="8"/><circle cx="245" cy="35" r="12" fill="#ffcb66"/></svg>',
  'config/demo.yaml': 'project: Gitloom\npreview:\n  enabled: true\n  formats: [svg, png, pdf]\n',
  'src/Main.java': 'public class Main {\n    public static void main(String[] args) {\n        System.out.println("Gitloom");\n    }\n}\n',
  'src/demo.py': 'def greet(name: str) -> str:\n    return f"你好，{name}"\n\nprint(greet("Gitloom"))\n'
}

const demoBinary: Record<string, { mimeType: string; base64: string }> = {
  'assets/graph.png': { mimeType: 'image/png', base64: 'iVBORw0KGgoAAAANSUhEUgAAAIAAAABACAMAAADlCI9NAAAABlBMVEUQIUFV4LcYtLsgAAAAl0lEQVR4nO2XQQ6AIAwE4f+f9miigrglHQk7D+hOyoFtKcYYY4z5NfUEjicU6h04PlWhkZ9m0MxPMujkfzQQfecI6Evr5o/Oi7zbDIHQu72hzEgWUPc2lj8wjBYQ97aQgIQFhg3o/CUEpBFbCQT7ZDyfF4j9hngf4BsR3gn5VozfBfxlxN+G/HX8oJAdf1Eg4o0xxpg9OAB2vwX+2aUPEQAAAABJRU5ErkJggg==' },
  'docs/preview.pdf': { mimeType: 'application/pdf', base64: 'JVBERi0xLjQKMSAwIG9iago8PCAvVHlwZSAvQ2F0YWxvZyAvUGFnZXMgMiAwIFIgPj4KZW5kb2JqCjIgMCBvYmoKPDwgL1R5cGUgL1BhZ2VzIC9LaWRzIFszIDAgUl0gL0NvdW50IDEgPj4KZW5kb2JqCjMgMCBvYmoKPDwgL1R5cGUgL1BhZ2UgL1BhcmVudCAyIDAgUiAvTWVkaWFCb3ggWzAgMCAzNjAgMjIwXSAvUmVzb3VyY2VzIDw8IC9Gb250IDw8IC9GMSA0IDAgUiA+PiA+PiAvQ29udGVudHMgNSAwIFIgPj4KZW5kb2JqCjQgMCBvYmoKPDwgL1R5cGUgL0ZvbnQgL1N1YnR5cGUgL1R5cGUxIC9CYXNlRm9udCAvSGVsdmV0aWNhID4+CmVuZG9iago1IDAgb2JqCjw8IC9MZW5ndGggNTMgPj4Kc3RyZWFtCkJUIC9GMSAyMiBUZiAzMiAxMDQgVGQgKEdpdGxvb20gLSBQREYgcHJldmlldykgVGogRVQKZW5kc3RyZWFtCmVuZG9iagp4cmVmCjAgNgowMDAwMDAwMDAwIDY1NTM1IGYgCjAwMDAwMDAwMDkgMDAwMDAgbiAKMDAwMDAwMDA1OCAwMDAwMCBuIAowMDAwMDAwMTE1IDAwMDAwIG4gCjAwMDAwMDAyNDEgMDAwMDAgbiAKMDAwMDAwMDMxMSAwMDAwMCBuIAp0cmFpbGVyCjw8IC9TaXplIDYgL1Jvb3QgMSAwIFIgPj4Kc3RhcnR4cmVmCjQxMwolJUVPRgo=' }
}
const samplePaths = [...Object.keys(demoText), ...Object.keys(demoBinary)]

const editedFiles = new Map<string, string>()

function demoContent(path: string, old = false, commit = false): string {
  if (!old && !commit && editedFiles.has(path)) return editedFiles.get(path)!
  const patch = (commit ? DEMO_COMMIT_DIFFS : DEMO_DIFFS)[path] ?? DEMO_COMMIT_DIFFS[path]
  if (!patch) return demoText[path] ?? ''
  return patch.split('\n').slice(4)
    .filter((line) => line.startsWith(' ') || line.startsWith(old ? '-' : '+'))
    .map((line) => line.slice(1)).join('\n')
}

const DEMO_COMMIT_FILES: CommitFile[] = [
  { status: 'M', path: 'src/renderer/src/views/HistoryView.tsx' },
  { status: 'A', path: 'src/renderer/src/lib/commitGraph.ts' },
  { status: 'M', path: 'README.md' }
]

const demoUpdateStatus: RepoUpdateStatus = {
  state: 'behind',
  message: '落后 origin/main 3 个提交。',
  branch: 'main',
  defaultBranch: 'main',
  behindDefault: 3,
  aheadOfDefault: 1,
  hasLocalDefault: true,
  localDefaultBehind: 3,
  localDefaultAhead: 0,
  ahead: 1,
  behind: 3,
  localChanges: 2,
  canFastForward: true
}

const demoBranches: BranchInfo[] = [
  { name: 'main', isCurrent: true },
  { name: 'feature/demo', isCurrent: false },
  // Checked out in other folders: the branch menu opens those instead of switching.
  { name: 'feature/worktree', isCurrent: false, worktreePath: '/home/preview/worktrees/demo-repo/feature-worktree' },
  { name: 'fix/old-worktree', isCurrent: false, worktreePath: '/home/preview/worktrees/old', worktreeMissing: true }
]

const demoWorktrees: WorktreeInfo[] = [
  { path: '/home/preview/demo-repo', branch: 'main', head: 'abc1234567890', isMain: true, isCurrent: true, locked: false, missing: false },
  { path: '/home/preview/worktrees/demo-repo/feature-worktree', branch: 'feature/worktree', head: 'abc1234567890', isMain: false, isCurrent: false, locked: false, missing: false },
  { path: '/home/preview/worktrees/old', branch: 'fix/old-worktree', head: 'abc1234567890', isMain: false, isCurrent: false, locked: false, missing: true }
]

const demoLog: CommitSummary[] = [
  {
    hash: 'abc1234567890',
    shortHash: 'abc1234',
    summary: 'Seed commit for browser preview',
    body: '',
    authorName: 'Preview',
    authorEmail: 'preview@local',
    date: new Date().toISOString()
  }
]

/** A year of plausible history for the demo mode — deterministic, so screenshots are stable. */
function demoYear(): CommitSummary[] {
  const people = [
    ['Demo Dev', 'demo@local'],
    ['Octo Cat', 'octo@local'],
    ['Hu Bot', 'hubot@local'],
    ['Mona Lisa', 'mona@local']
  ]
  const subjects = ['Ajusta o grafo', 'Corrige o tema claro', 'Novo cartão no chat', 'Refatora o store', 'Atualiza dependências', 'Melhora o diff', 'Testes do rebase', 'Textos em espanhol']
  const commits: CommitSummary[] = []
  let seed = 7
  const rand = (): number => {
    seed = (seed * 9301 + 49297) % 233280
    return seed / 233280
  }
  for (let day = 0; day < 365; day++) {
    // Busier lately, quiet weekends, a vacation gap in the middle.
    const date = new Date(Date.now() - day * 86400e3)
    const weekend = date.getDay() === 0 || date.getDay() === 6
    if (day > 150 && day < 175) continue
    const intensity = (weekend ? 0.15 : 0.7) * (day < 60 ? 1.6 : 1)
    const count = Math.floor(rand() * 4 * intensity)
    for (let k = 0; k < count; k++) {
      const [authorName, authorEmail] = people[Math.floor(Math.pow(rand(), 1.8) * people.length)]
      date.setHours(9 + Math.floor(rand() * 10), Math.floor(rand() * 60))
      const hash = (Math.floor(rand() * 0xffffffff).toString(16) + day.toString(16) + k).padEnd(12, '0')
      commits.push({ hash, shortHash: hash.slice(0, 7), summary: subjects[Math.floor(rand() * subjects.length)], body: '', authorName, authorEmail, date: date.toISOString() })
    }
  }
  return commits
}

const DEMO_ROOT = DEMO_PATH.replace(/Gitloom$/, '')
const recentGroups: RepoGroup[] = []
// Not derived from the list length: that reissues an id after a delete.
let lastGroupId = 0
const recent: RecentRepository[] = [
  { path: DEMO_PATH, name: 'Gitloom', groupId: null, missing: false },
  { path: `${DEMO_ROOT}payments-api`, name: 'payments-api', groupId: null, missing: false },
  { path: `${DEMO_ROOT}marketing-site`, name: 'marketing-site', groupId: null, missing: false },
  { path: `${DEMO_ROOT}design-tokens`, name: 'design-tokens', groupId: null, missing: false },
  { path: `${DEMO_ROOT}local-scripts`, name: 'local-scripts', groupId: null, missing: false },
  { path: `${DEMO_ROOT}legacy-erp`, name: 'legacy-erp', groupId: null, missing: false },
  { path: `${DEMO_ROOT}old-prototype`, name: 'old-prototype', groupId: null, missing: true }
]

// One recent repository per state the start screen can draw.
function demoRepoStatus(path: string): RepoUpdateStatus {
  const base = {
    ...demoUpdateStatus,
    localChanges: 0,
    ahead: 0,
    behind: 0,
    refreshing: false,
    lastCommit: { subject: '调整页头间距与图标对齐', date: new Date(Date.now() - 3 * 3600_000).toISOString() }
  }
  if (path.endsWith('payments-api')) {
    return { ...base, state: 'diverged', branch: 'develop', defaultBranch: 'main', localDefaultAhead: 2, localDefaultBehind: 5, behindDefault: 5, canFastForward: false, message: '本地 main 已与 origin/main 分叉。' }
  }
  if (path.endsWith('marketing-site')) {
    return { ...base, state: 'upToDate', branch: 'main', behindDefault: 0, localDefaultBehind: 0, aheadOfDefault: 0, canFastForward: false, message: '已与 origin/main 保持同步。' }
  }
  if (path.endsWith('design-tokens')) {
    return { ...base, state: 'upToDate', branch: 'feature/light-theme', behindDefault: 0, localDefaultBehind: 0, ahead: 3, localChanges: 4, canFastForward: false, message: '已与 origin/main 保持同步。' }
  }
  if (path.endsWith('local-scripts')) {
    return { ...base, state: 'noRemote', branch: 'main', defaultBranch: null, behindDefault: 0, localDefaultBehind: 0, ahead: 2, localChanges: 1, canFastForward: false, message: '尚未配置远程仓库。' }
  }
  if (path.endsWith('legacy-erp')) {
    return { ...base, state: 'failed', branch: 'master', behindDefault: 0, canFastForward: false, message: 'fatal: 无法读取远程仓库。' }
  }
  return demoUpdateStatus
}
function addRecent(paths: string[]): RecentReposData {
  // 与桌面端一致，批量导入不改变上次打开的标签。
  const incoming = [...new Set(paths)].map((path) => {
    const index = recent.findIndex((r) => r.path === path)
    return index < 0 ? newRecent(path) : recent.splice(index, 1)[0]
  })
  recent.unshift(...incoming)
  if (paths.length === 1) {
    const group = recentGroups.find((g) => g.id === incoming[0].groupId)
    if (group) group.lastRepoPath = incoming[0].path
  }
  return recentData()
}

const recentData = (): RecentReposData => {
  for (const group of recentGroups) {
    group.repoOrder = orderedGroupRepos(group, recent).map((r) => r.path)
    if (!group.repoOrder.includes(group.lastRepoPath ?? '')) group.lastRepoPath = null
    if (!workspaceColorVar(group.color)) group.color = null
  }
  return structuredClone({ groups: recentGroups, repos: recent })
}
const newRecent = (path: string): RecentRepository => ({
  path,
  name: path.split(/[/\\]/).pop() ?? path,
  groupId: null,
  missing: false
})

// A small but branchy history so the History graph can be reviewed in the
// browser preview: a feature branch merged into main, one still open, a
// remote-only branch and a release tag.
function demoCommit(
  id: string,
  summary: string,
  author: string,
  hoursAgo: number,
  parents: string[],
  refs: GraphCommit['refs'] = []
): GraphCommit {
  const hash = id.padEnd(40, '0')
  return {
    hash,
    shortHash: hash.slice(0, 7),
    authorName: author,
    authorEmail: `${author.toLowerCase().replace(/\s+/g, '.')}@example.com`,
    date: new Date(Date.now() - hoursAgo * 3_600_000).toISOString(),
    summary,
    body: '',
    parents: parents.map((p) => p.padEnd(40, '0')),
    refs
  }
}

const demoGraph: GraphCommit[] = [
  demoCommit('a1f3c90', '历史记录新增提交图谱', '林夏', 1, ['b27d4e1'], [
    { name: 'main', kind: 'local', current: true }
  ]),
  demoCommit('c4e81aa', '为助手执行结果加入可视化卡片', '周远', 3, ['d9b2f07'], [
    { name: 'feature/agent-cards', kind: 'local' },
    { name: 'origin/feature/agent-cards', kind: 'remote' }
  ]),
  demoCommit('b27d4e1', '修复虚拟滚动历史列表的滚动问题', '林夏', 5, ['e55a0c3'], [
    { name: 'origin/main', kind: 'remote' }
  ]),
  demoCommit('e55a0c3', "合并分支 'feature/blame'", '许墨', 9, ['f0c7d21', '7aa9e34']),
  demoCommit('7aa9e34', '按代码存续时间着色逐行追溯', '许墨', 12, ['18bd5f2']),
  demoCommit('d9b2f07', '搭建 ToolVisual 组件骨架', '周远', 14, ['f0c7d21']),
  demoCommit('18bd5f2', '文件时间线显示增删行数', '许墨', 20, ['f0c7d21']),
  demoCommit('f0c7d21', '准备 0.1.0 版本发布', '林夏', 30, ['3e9c6b8'], [{ name: 'v0.1.0', kind: 'tag' }]),
  demoCommit('9d04e5b', '浅色主题实验', '顾南', 34, ['3e9c6b8'], [
    { name: 'origin/experiment/light', kind: 'remote' }
  ]),
  demoCommit('3e9c6b8', '带阶段进度的拉取请求面板', '周远', 40, ['2c5aa10']),
  demoCommit('2c5aa10', '在差异视图中按区块暂存', '林夏', 52, ['0b1e2f3']),
  demoCommit('0b1e2f3', '初始提交', '林夏', 80, [])
]

function demoBlame(path: string): FileBlame {
  const source = [
    "import { useMemo } from 'react'",
    "import { computeGraphLayout } from '../lib/commitGraph'",
    '',
    'export function Graph({ commits }) {',
    '  const layout = useMemo(() => computeGraphLayout(commits), [commits])',
    '  if (layout.rows.length === 0) return null',
    '  return (',
    '    <svg width={layout.width}>',
    '      {layout.rows.map((row) => <Row key={row.hash} row={row} />)}',
    '    </svg>',
    '  )',
    '}'
  ]
  const owners = [11, 11, 11, 7, 6, 4, 7, 2, 0, 2, 7, 11]
  const commits: FileBlame['commits'] = {}
  const lines = source.map((content, i) => {
    const c = demoGraph[owners[i]]
    commits[c.hash] = { hash: c.hash, shortHash: c.shortHash, authorName: c.authorName, date: c.date, summary: c.summary, uncommitted: false }
    return { line: i + 1, content, hash: c.hash }
  })
  return { path, rev: null, lines, commits, totalLines: lines.length, truncated: false }
}

const okGit = (): GitResult => ({ exitCode: 0, stdout: '', stderr: '' })

// Demo data for Settings › Identidade, Ações da IA and Diagnóstico.
let demoGlobalIdentity: GitIdentityValues = { name: 'Demo Dev', email: 'demo@example.com' }
let demoLocalIdentity: GitIdentityValues | null = null

function demoRepoIdentity(profiles: IdentityProfile[]): RepoIdentity {
  if (demoLocalIdentity) {
    return { ...demoLocalIdentity, source: 'local', profileId: null, remoteOwner: 'demo-dev' }
  }
  // localStorage.demoIdentityMismatch = '1' shows the commit-box warning.
  const mismatch = localStorage.getItem('demoIdentityMismatch') === '1'
  const profile = profiles.find((p) => p.account?.toLowerCase() === 'demo-dev')
  if (profile && !mismatch) {
    return { name: profile.name, email: profile.email, source: 'profile', profileId: profile.id, remoteOwner: 'demo-dev' }
  }
  return { ...demoGlobalIdentity, source: 'global', profileId: null, remoteOwner: 'demo-dev' }
}

const demoAiLog: AiActionEntry[] = [
  {
    id: 'demo-3',
    at: new Date(Date.now() - 4 * 60_000).toISOString(),
    repoPath: 'C:/Users/demo/projetos/gitloom-demo',
    tool: 'push',
    headline: 'Enviar main para origin',
    severity: 'danger',
    decision: 'blocked',
    outcome: null,
    detail: 'main está protegida nas regras da IA: crie uma branch antes de commitar ou enviar.'
  },
  {
    id: 'demo-2',
    at: new Date(Date.now() - 38 * 60_000).toISOString(),
    repoPath: 'C:/Users/demo/projetos/gitloom-demo',
    tool: 'commit',
    headline: 'Commit: corrige validação do formulário',
    severity: 'write',
    decision: 'approved',
    outcome: 'completed',
    detail: 'Commit a1b2c3d criado em feature/form.'
  },
  {
    id: 'demo-1',
    at: new Date(Date.now() - 26 * 3600_000).toISOString(),
    repoPath: 'C:/Users/demo/projetos/gitloom-demo',
    tool: 'delete_merged_branches',
    headline: 'Apagar 3 branches já integradas',
    severity: 'danger',
    decision: 'rejected',
    outcome: null,
    detail: null
  }
]

let demoLongPaths = false
function demoDiagnostics(cwd: string | null, includeGithub: boolean): DiagnosticCheck[] {
  const checks: DiagnosticCheck[] = [
    { id: 'git', status: 'ok', reason: 'ok', value: '2.56.1.windows.1', fix: null },
    { id: 'identity', status: 'ok', reason: 'ok', value: `${demoGlobalIdentity.name} <${demoGlobalIdentity.email}>`, fix: null },
    demoLongPaths
      ? { id: 'longPaths', status: 'ok', reason: 'ok', value: null, fix: null }
      : { id: 'longPaths', status: 'warn', reason: 'disabled', value: null, fix: { id: 'enableLongPaths', command: 'git config --global core.longpaths true' } },
    { id: 'lfs', status: 'info', reason: 'notInstalled', value: null, fix: null },
    { id: 'credentialHelper', status: 'ok', reason: 'ok', value: 'manager', fix: null },
    { id: 'github', status: 'ok', reason: 'ok', value: 'demo-dev', fix: null }
  ]
  if (cwd) checks.splice(2, 0, { id: 'safeDirectory', status: 'ok', reason: 'ok', value: cwd, fix: null })
  return sortChecks(includeGithub ? checks : checks.filter((check) => check.id !== 'github'))
}

function installBrowserApiStub(): void {
  if (typeof window === 'undefined' || window.api) return

  const api: Api = {
    app: {
      getVersion: async () => '0.1.0-browser-preview',
      getUpdateStatus: async (): Promise<UpdateStatus> => ({
        state: 'disabled',
        reason: 'Atualizações automáticas só funcionam na versão instalada.'
      }),
      checkForUpdates: async (): Promise<UpdateStatus> => ({
        state: 'disabled',
        reason: 'Atualizações automáticas só funcionam na versão instalada.'
      }),
      quitAndInstall: async () => undefined,
      // No page capture outside Electron; the chat then clears without the dust effect.
      capturePage: async () => {
        throw new Error('Captura de página indisponível no navegador.')
      },
      showNotification: async () => undefined,
      onNotificationClicked: () => () => undefined,
      onUpdateStatus: () => () => undefined
    },
    git: {
      repositoryRoot: async (cwd) => cwd,
      scanForRepositories: async () => [],
      init: async () => undefined,
      initialCommit: async () => undefined,
      clone: async () => ({ status: 'ok' as const }),
      cancelClone: async () => undefined,
      addUpstreamRemote: async () => undefined,
      upstreamStatus: async () => null,
      fetchUpstream: async () => undefined,
      syncWithUpstream: async () => ({ branch: 'main', brought: 0, pushed: false }),
      onCloneProgress: () => () => undefined,
      status: async () => demoStatus,
      stage: async () => undefined,
      unstage: async () => undefined,
      discard: async () => undefined,
      workingDiff: async (cwd, file, staged, version) => {
        const diffText = await api.git.diff(file, cwd, staged)
        if (version === diffText) return null
        const contents = await api.git.diffFileContents(cwd, file, staged ? 'staged' : 'unstaged')
        return { diffText, contents, version: diffText }
      },
      diffFileContents: async (_cwd, file, source, refName) => {
        const path = file.replace(/\\/g, '/')
        const binary = !!demoBinary[path]
        const commit = source === 'commit'
        const label = commit ? refName?.slice(0, 7) : refName
        const [oldLabel, newLabel] = source === 'unstaged' ? ['Index', 'Working Tree']
          : source === 'staged' ? ['HEAD', 'Staged'] : [label + '^', label ?? '']
        // 演示补丁没有区块之间的完整源码，拼接出的短文本不能按原始行号展开。
        const partial = !commit && /@@ -(?!1[, ])/.test(DEMO_DIFFS[path] ?? '')
        const added = commit && DEMO_COMMIT_FILES.some((f) => f.path === path && f.status === 'A')
        return {
          oldContent: binary || partial || added ? null : demoContent(path, true, commit),
          newContent: binary || partial ? null : demoContent(path, false, commit),
          oldLabel, newLabel, binary, tooLarge: false
        }
      },
      diff: async (path) => DEMO_DIFFS[path.replace(/\\/g, '/')] ?? '',
      diffStagedAll: async () =>
        [DEMO_DIFFS['src/renderer/src/views/ChangesView.tsx']].join('\n'),
      diffUnstagedAll: async () =>
        [DEMO_DIFFS['src/main/gitProcess.ts'], DEMO_DIFFS['README.md']].join('\n'),
      branchDiff: async () => '',
      revisionDiff: async () => DEMO_DIFFS['src/renderer/src/views/ChangesView.tsx'] ?? '',
      commit: async () => undefined,
      commitTarget: async (_cwd, paths) => ({ branch: 'main', head: 'demo-head', tree: 'demo-tree', paths }),
      applyPatch: async () => undefined,
      resetSoftHead: async () => undefined,
      commitAmend: async () => undefined,
      scanSensitive: async () => ({ findings: [], truncated: false }),
      scanSensitiveHistory: async () => ({ findings: [], truncated: false }),
      branches: async () => demoBranches,
      worktrees: async () => demoWorktrees,
      pruneWorktrees: async () => [],
      createBranch: async () => undefined,
      // Like git: a branch checked out in another worktree is refused.
      switchBranch: async (name: string): Promise<SwitchBranchResult> => {
        const worktreePath = demoBranches.find((b) => b.name === name)?.worktreePath
        return worktreePath ? { switched: false, worktreePath } : { switched: true }
      },
      log: async () => (demoGithub() ? demoYear() : demoLog),
      commitFiles: async () => DEMO_COMMIT_FILES,
      commitDiff: async (_hash, path) => DEMO_COMMIT_DIFFS[path] ?? '',
      commitDetails: async () => ({ ...demoGraph[0], parents: demoGraph[0].parents }),
      commitPatch: async () => DEMO_COMMIT_DIFFS['src/renderer/src/views/HistoryView.tsx'] ?? '',
      remoteUrl: async () => 'https://github.com/demo/gitloom.git',
      getIdentity: async () => ({
        local: demoLocalIdentity ? { ...demoLocalIdentity } : { name: null, email: null },
        global: { ...demoGlobalIdentity }
      }),
      setIdentity: async () => undefined,
      listFiles: async () =>
        demoGithub()
          ? [
              ...Array.from({ length: 140 }, (_, i) => `src/renderer/src/file${i}.tsx`),
              ...Array.from({ length: 60 }, (_, i) => `src/main/mod${i}.ts`),
              ...Array.from({ length: 22 }, (_, i) => `src/styles/s${i}.css`),
              ...Array.from({ length: 12 }, (_, i) => `docs/page${i}.md`),
              ...samplePaths,
              'package.json',
              'tsconfig.json',
              ...Array.from({ length: 9 }, (_, i) => `assets/icon${i}.png`)
            ]
          : ['README.md', ...samplePaths],
      readFileForAgent: async () => '// preview de browser: conteúdo indisponível\n',
      fetch: async () => undefined,
      fetchDryRun: async () => okGit(),
      pull: async () => okGit(),
      push: async (_cwd: string, _branch: string, _setUpstream: boolean, _expectedHead?: string, _expectedRemoteUrl?: string) => undefined,
      forcePush: async () => undefined,
      stashPatch: async () => '',
      revertCommit: async () => ({ stdout: '', stderr: '', exitCode: 0 }),
      remoteBranches: async () => [],
      lockedFiles: async () => [],
      setLockedFiles: async (paths: string[]) => paths,
      branchIntegration: async () => ({ base: 'origin/main', protectedNames: ['main', 'master'], branches: [] }),
      deleteIntegratedBranches: async () => [],
      checkoutRemoteBranch: async () => ({ switched: true as const }),
      deleteBranch: async () => undefined,
      branchDeleteCheck: async () => {
        throw new Error('Not available in the browser preview.')
      },
      deleteCheckedBranch: async () => undefined,
      renameBranch: async () => undefined,
      deleteRemoteBranch: async () => undefined,
      repoUpdateStatus: async (cwd: string) => demoRepoStatus(cwd),
      reposNeedingFetch: async (paths: string[]) => paths,
      updateToDefaultBranch: async () => ({
        outcome: 'updated' as const,
        message: '3 commit(s) baixado(s) em "main" (preview).',
        commitsPulled: 3
      }),
      merge: async () => okGit(),
      abortOperation: async () => undefined,
      operationInProgress: async () => null,
      continueOperation: async () => ({ stdout: '', stderr: '', exitCode: 0 }),
      conflictSides: async () => ({ ours: true, theirs: true }),
      resolveConflictWithSide: async () => undefined,
      conflictDiff3: async () => null,
      stashList: async () => [],
      stashPush: async () => undefined,
      stashApply: async () => undefined,
      stashPop: async () => undefined,
      stashDrop: async () => undefined,
      addToGitIgnore: async () => ({ success: true, message: 'Adicionado ao .gitignore (preview).' }),
      stopTracking: async () => ({ success: true, message: '' }),
      resolveCaseCollision: async () => undefined,
      locateFileInHistory: async (_cwd: string, path: string) => ({
        path,
        upstream: 'origin/main',
        localCommits: [],
        undoCount: 0,
        onRemote: false,
        existsOnDisk: true,
        inIndex: true
      }),
      isPathIgnored: async () => false,
      isCommitPublished: async () => false,
      undoUnpublishedCommit: async () => undefined,
      graphLog: async (_cwd, _limit, _path, _all, branch) => {
        if (!branch) return demoGraph
        const matching = demoGraph.filter((c) => c.refs.some((r) => r.name === branch))
        return matching.length > 0 ? matching : demoGraph
      },
      logWithStats: async () => demoGraph.slice(0, 6).map((c, i) => ({ ...c, additions: 12 * (i + 1), deletions: 3 * i, files: i + 1 })),
      // Every demo commit counts as a hit: enough to see search_history's answer.
      searchHistory: async (_cwd: string, query: string) => ({
        terms: query.split(',').map((t) => t.trim().toLowerCase()).filter(Boolean),
        paths: ['src/renderer/src/lib/ai/'],
        pathsCut: false,
        hits: demoGraph.slice(0, 3).map((commit, i) => ({ commit, byMessage: i === 0, files: ['src/renderer/src/lib/ai/tools.ts'] }))
      }),
      commitFileStats: async () => [
        { path: 'src/renderer/src/views/HistoryView.tsx', status: 'M', additions: 84, deletions: 12, binary: false },
        { path: 'src/renderer/src/lib/commitGraph.ts', status: 'A', additions: 140, deletions: 0, binary: false },
        { path: 'README.md', status: 'M', additions: 2, deletions: 1, binary: false }
      ],
      commitRange: async () => ({ commits: demoGraph.slice(1, 4), total: 3 }),
      refsContaining: async () => [
        { name: 'main', kind: 'local' as const, current: true },
        { name: 'origin/main', kind: 'remote' as const },
        { name: 'v0.1.0', kind: 'tag' as const }
      ],
      fileBlame: async (_cwd: string, path: string) => demoBlame(path),
      fileTimeline: async () => demoGraph.slice(0, 7).map((c, i) => ({ ...c, additions: 20 - i * 2, deletions: i })),
      listTags: async () => [
        { name: 'v0.1.0', target: demoGraph[6].hash, shortTarget: demoGraph[6].shortHash, date: demoGraph[6].date, annotated: true, message: 'v0.1.0' }
      ],
      createTag: async (_cwd: string, name: string) => ({
        name,
        target: demoGraph[0].hash,
        shortTarget: demoGraph[0].shortHash,
        date: new Date().toISOString(),
        annotated: true,
        message: name
      }),
      pushTag: async () => undefined,
      latestTag: async () => 'v0.1.0',
      localRebaseInfo: async () => ({
        branch: 'main',
        head: demoGraph[0].hash,
        base: demoGraph[3].hash,
        commits: demoGraph.slice(0, 3).reverse(),
        blocked: null
      }),
      runLocalRebase: async () => ({ newHead: demoGraph[0].hash, commitCount: 2 }),
      workingTreeStats: async () => ({
        staged: [{ path: 'src/renderer/src/views/ChangesView.tsx', additions: 48, deletions: 12, binary: false }],
        unstaged: [
          { path: 'src/main/gitProcess.ts', additions: 32, deletions: 4, binary: false },
          { path: 'README.md', additions: 1, deletions: 1, binary: false }
        ]
      }),
      branchOverview: async () => [
        { name: 'main', isCurrent: true, date: new Date(Date.now() - 3600e3).toISOString(), subject: 'Grafo do histórico', upstream: 'origin/main', ahead: 1, behind: 3, gone: false },
        { name: 'feature/novo-grafo', isCurrent: false, date: new Date(Date.now() - 2 * 86400e3).toISOString(), subject: 'Layout das faixas', upstream: 'origin/feature/novo-grafo', ahead: 2, behind: 0, gone: false },
        { name: 'fix/espaco-em-branco', isCurrent: false, date: new Date(Date.now() - 21 * 86400e3).toISOString(), subject: 'Corrige espaço', upstream: 'origin/fix/espaco-em-branco', ahead: 0, behind: 0, gone: true },
        { name: 'experimento', isCurrent: false, date: new Date(Date.now() - 90 * 86400e3).toISOString(), subject: 'Teste local', upstream: null, ahead: 0, behind: 0, gone: false }
      ],
      repoChurn: async () => ({
        commits: Array.from({ length: 60 }, (_, i) => ({
          date: new Date(Date.now() - i * 2.5 * 86400e3).toISOString(),
          additions: 20 + ((i * 37) % 160),
          deletions: 5 + ((i * 23) % 70)
        })),
        hotspots: [
          { path: 'src/renderer/src/views/ChangesView.tsx', commits: 18, additions: 640, deletions: 210 },
          { path: 'src/main/gitProcess.ts', commits: 14, additions: 820, deletions: 120 },
          { path: 'src/renderer/src/store/repoStore.ts', commits: 11, additions: 300, deletions: 140 },
          { path: 'src/shared/i18n/messages/main.ts', commits: 7, additions: 160, deletions: 40 },
          { path: 'package.json', commits: 5, additions: 12, deletions: 9 }
        ],
        truncated: false
      })
    },
    fs: {
      readRepoFile: async (_cwd, file, maxBytes) => {
        const content = demoContent(file.replace(/\\/g, '/'))
        if (maxBytes == null) return content
        return new TextDecoder().decode(new TextEncoder().encode(content).slice(0, maxBytes))
      },
      readRepoFileBinary: async (_cwd, file, maxBytes = 25 * 1024 * 1024) => {
        const path = file.replace(/\\/g, '/')
        const { mimeType, base64 } = demoBinary[path] ?? {
          mimeType: path.endsWith('.svg') ? 'image/svg+xml' : 'application/octet-stream',
          base64: btoa(String.fromCharCode(...new TextEncoder().encode(demoContent(path))))
        }
        const size = atob(base64).length
        const tooLarge = size > Math.min(maxBytes, 50 * 1024 * 1024)
        return { base64: tooLarge ? '' : base64, mimeType, size, tooLarge }
      },
      writeRepoFile: async (_cwd, file, content) => { editedFiles.set(file.replace(/\\/g, '/'), content) },
      resolveRepoPath: async (_cwd, path) => `${DEMO_PATH}\\${path.replace(/\//g, '\\')}`,
      pathExists: async () => true,
      copyRepoEntry: async () => undefined,
      moveRepoEntry: async () => undefined,
      deleteRepoEntry: async () => undefined
    },
    baseFolder: {
      suggest: async () => 'C:\\Users\\demo\\Documents\\GitHub',
      inspect: async (path) => ({
        path,
        exists: true,
        notFolder: false,
        writable: true,
        isRepository: false,
        repositories: [DEMO_PATH]
      }),
      create: async () => undefined
    },
    shell: {
      showItemInFolder: async () => undefined,
      openPath: async () => ''
    },
    dialogs: {
      openDirectory: async () => DEMO_PATH,
      savePatch: async (name: string) => name
    },
    secrets: {
      save: async (key, value) => {
        secrets.set(key, value)
      },
      get: async (key) => secrets.get(key) ?? null,
      delete: async (key) => {
        secrets.delete(key)
      }
    },
    // The browser preview has no main process, so there is nowhere to hold a
    // GitHub session — every call fails the same way instead of pretending.
    github: {
      getOAuthAppInfo: async () => ({ clientId: '', scopes: [], revokeUrl: 'https://github.com/settings/applications' }),
      deviceFlowStart: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      deviceFlowPoll: async () => ({ status: 'error' as const, errorMessage: GITHUB_UNAVAILABLE }),
      deviceFlowCancel: async () => undefined,

      // Opt-in demo session (localStorage.demoGithub = '1') so the Pull
      // Requests screen can be designed in the browser; off by default.
      getSession: async () => (demoGithub() ? DEMO_USER : null),
      loginWithPat: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      logout: async () => undefined,

      listRepositoryOwners: async () => [{ login: 'demo', kind: 'user' as const, avatarUrl: '' }],
      getForkSource: async () => {
        throw new Error('GitHub indisponível na pré-visualização do navegador.')
      },
      forkRepository: async () => {
        throw new Error('GitHub indisponível na pré-visualização do navegador.')
      },
      publishRepository: async (_cwd: string, input: { owner: string; name: string }) => ({
        fullName: `${input.owner}/${input.name}`,
        htmlUrl: `https://github.com/${input.owner}/${input.name}`,
        branch: 'main'
      }),
      listUserRepos: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      listUserReposWithToken: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },

      getRepositoryCollaborators: async () => {
        if (!demoGithub()) throw new Error(GITHUB_UNAVAILABLE)
        const variant = demoCollaboratorVariant()
        if (variant === 'denied') throw new Error('GitHub recusou a solicitação (403).')
        if (variant === 'noAccess') {
          return { ownerLogin: 'demo', ownerKind: 'user' as const, canView: false, canAdminister: false, collaborators: [], invitations: [], invitationsError: null }
        }
        const collaborators =
          variant === 'org'
            ? demoCollaborators
            : demoCollaborators.filter((c) => c.direct).map((c) => (c.role === 'admin' ? c : { ...c, role: 'write' }))
        return {
          ownerLogin: 'demo',
          ownerKind: variant === 'org' ? ('org' as const) : ('user' as const),
          canView: true,
          canAdminister: variant !== 'readOnly',
          collaborators,
          invitations: variant === 'readOnly' ? [] : demoInvitations,
          invitationsError: null
        }
      },
      getReceivedInvitations: async () => (demoGithub() ? demoReceivedInvitations : null),
      acceptInvitation: async (_host, id) => {
        demoReceivedInvitations = demoReceivedInvitations.filter((i) => i.id !== id)
      },
      declineInvitation: async (_host, id) => {
        demoReceivedInvitations = demoReceivedInvitations.filter((i) => i.id !== id)
      },
      getNotifications: async () => (demoGithub() ? demoNotifications : null),
      markNotificationRead: async (_host, threadId) => {
        demoNotifications = demoNotifications.filter((n) => n.id !== threadId)
      },
      markAllNotificationsRead: async () => {
        demoNotifications = []
      },
      getRecentStars: async () =>
        demoGithub()
          ? (
              [
                ['ana-souza', 'demo/gitloom', 3],
                ['bruno-lima', 'demo/gitloom', 28],
                ['carla-dev', 'demo/api-pagamentos', 74],
                ['dmitri-k', 'demo/gitloom', 150],
                ['elisa-m', 'demo/site', 240],
                ['fabio-r', 'demo/api-pagamentos', 410],
                ['gabi-tech', 'demo/gitloom', 600]
              ] as const
            ).map(([login, repoFullName, hours]) => ({
              repoFullName,
              login,
              avatarUrl: '',
              profileUrl: `https://github.com/${login}`,
              starredAt: new Date(Date.now() - hours * 60 * 60 * 1000).toISOString()
            }))
          : null,
      searchUsers: async (_host, query) => {
        if (!demoGithub()) throw new Error(GITHUB_UNAVAILABLE)
        const q = query.toLowerCase()
        const users = DEMO_USERS.filter((u) => u.login.includes(q) || u.name?.toLowerCase().includes(q))
        return { total: users.length, users }
      },
      getUser: async (_host, login) => {
        if (!demoGithub()) throw new Error(GITHUB_UNAVAILABLE)
        return DEMO_USERS.find((u) => u.login === login.toLowerCase()) ?? null
      },
      searchRepositories: async () => {
        if (!demoGithub()) throw new Error(GITHUB_UNAVAILABLE)
        return { total: 0, items: [] }
      },
      addCollaborator: async (_host, _owner, _repo, username, role) => {
        if (!demoGithub()) throw new Error(GITHUB_UNAVAILABLE)
        if (username.toLowerCase() === 'ghost-user') throw new Error(`O GitHub não encontrou ${username}, ou sua conta não pode gerenciar este repositório.`)
        const existing = demoCollaborators.find((c) => c.login.toLowerCase() === username.toLowerCase())
        if (existing) {
          if (role) existing.role = role
          existing.direct = true
          return { kind: 'added' as const }
        }
        const invitation = { id: Date.now(), login: username, avatarUrl: null, role: role ?? 'write', createdAt: new Date().toISOString(), expired: false }
        demoInvitations = [invitation, ...demoInvitations]
        return { kind: 'invited' as const, invitation }
      },
      removeCollaborator: async (_host, _owner, _repo, username) => {
        demoCollaborators = demoCollaborators.filter((c) => c.login !== username)
      },
      cancelRepositoryInvitation: async (_host, _owner, _repo, invitationId) => {
        demoInvitations = demoInvitations.filter((i) => i.id !== invitationId)
      },

      listPullRequests: async (_host, _owner, _repo, state) =>
        demoGithub() ? DEMO_PRS.filter((pr) => state === 'all' || pr.state === state) : [],
      searchPullRequests: async (_host, _owner, _repo, terms, author, state = 'all') =>
        (demoGithub() ? DEMO_PRS : []).filter(
          (pr) =>
            (state === 'all' || pr.state === state) &&
            (!author || pr.authorLogin === author) &&
            (terms.length === 0 || terms.some((t) => pr.title.toLowerCase().includes(t)))
        ),
      listIssues: async () => ({ issues: [], more: false }),
      getIssue: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      createIssue: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      setIssueState: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      getCiFailures: async (_host, _owner, _repo, ref) => ({ sha: ref, pending: [], failures: [], unread: 0, checksError: null, statusesError: null }),
      listWorkflowRuns: async () => ({ total: 0, runs: [] }),
      getWorkflowRun: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      listWorkflowJobs: async () => [],
      getJobLog: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      rerunWorkflowRun: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      cancelWorkflowRun: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      listWorkflows: async () => [],
      getWorkflowDispatch: async () => ({ dispatchable: false, inputs: [] }),
      dispatchWorkflow: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      setWorkflowEnabled: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      checkWorkflowFile: async () => ({ ok: true }),
      getActionVersions: async (_host: string, action: string) => ({ action, latest: null, majors: [] }),
      // The demo history's first commit came in through the first demo PR.
      pullRequestsForCommit: async (_host, _owner, _repo, sha) => (demoGithub() && sha === demoGraph[0]?.hash ? DEMO_PRS.slice(0, 1) : []),
      getPullRequest: async (_host, _owner, _repo, number) => {
        const pr = demoGithub() ? DEMO_PRS.find((p) => p.number === number) : undefined
        if (!pr) throw new Error(GITHUB_UNAVAILABLE)
        return { ...pr, mergeable: pr.number !== 17, mergeableState: pr.number === 17 ? 'dirty' : 'clean' }
      },
      getBranchRules: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      getPullRequestStatus: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      createPullRequest: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      listPullRequestFiles: async () => (demoGithub() ? DEMO_PR_FILES : []),
      listPullRequestComments: async () => (demoGithub() ? DEMO_PR_COMMENTS : []),
      addPullRequestComment: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      mergePullRequest: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      setPullRequestState: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      addPullRequestReviewComment: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      },
      submitPullRequestReview: async () => {
        throw new Error(GITHUB_UNAVAILABLE)
      }
    },
    repoOrganize: {
      plan: async (root) => ({ root, rootIsRepository: false, moves: [], alreadyOrganized: 0, skipped: [] }),
      apply: async () => ({ moved: [], failed: [], suspect: [], recent: recentData() }),
      onProgress: () => () => undefined
    },
    recentRepos: {
      list: async () => recentData(),
      add: async (path) => addRecent([path]),
      addMany: async (paths) => addRecent(paths),
      remove: async (path) => {
        const i = recent.findIndex((r) => r.path === path)
        if (i >= 0) recent.splice(i, 1)
        return recentData()
      },
      createGroup: async (name, color = null) => {
        recentGroups.push({ id: `g${++lastGroupId}`, name: name.trim(), collapsed: false, color, repoOrder: [], lastRepoPath: null })
        return recentData()
      },
      updateGroup: async (id, patch) => {
        const group = recentGroups.find((g) => g.id === id)
        if (group) {
          if (patch.name?.trim()) group.name = patch.name.trim()
          if (patch.color !== undefined) group.color = patch.color
          if (patch.repoOrder) group.repoOrder = patch.repoOrder
        }
        return recentData()
      },
      setGroupRepos: async (id, paths) => {
        const group = recentGroups.find((g) => g.id === id)
        if (group) {
          for (const r of recent) if (r.groupId === id) r.groupId = null
          for (const path of paths) {
            const repo = recent.find((r) => r.path === path) ?? newRecent(path)
            if (!recent.includes(repo)) recent.push(repo)
            repo.groupId = id
          }
          group.repoOrder = paths
        }
        return recentData()
      },
      renameGroup: async (id, name) => {
        const group = recentGroups.find((g) => g.id === id)
        if (group) group.name = name
        return recentData()
      },
      deleteGroup: async (id) => {
        const i = recentGroups.findIndex((g) => g.id === id)
        if (i >= 0) recentGroups.splice(i, 1)
        for (const repo of recent) if (repo.groupId === id) repo.groupId = null
        return recentData()
      },
      setRepoGroup: async (path, groupId) => {
        const repo = recent.find((r) => r.path === path)
        if (repo) repo.groupId = groupId
        return recentData()
      },
      setGroupCollapsed: async (id, collapsed) => {
        const group = recentGroups.find((g) => g.id === id)
        if (group) group.collapsed = collapsed
        return recentData()
      }
    },
    identity: {
      getOverview: async (cwd) => ({
        global: { ...demoGlobalIdentity },
        profiles: appSettings.identityProfiles,
        repo: cwd ? demoRepoIdentity(appSettings.identityProfiles) : null
      }),
      setGlobal: async (values) => {
        demoGlobalIdentity = { name: values.name, email: values.email }
        return { global: { ...demoGlobalIdentity }, profiles: appSettings.identityProfiles, repo: null }
      },
      setRepo: async (_cwd, values) => {
        demoLocalIdentity = { name: values.name, email: values.email }
        return demoRepoIdentity(appSettings.identityProfiles)
      },
      clearRepo: async () => {
        demoLocalIdentity = null
        return demoRepoIdentity(appSettings.identityProfiles)
      },
      saveProfiles: async (profiles) => {
        appSettings = { ...appSettings, identityProfiles: profiles }
        return { global: { ...demoGlobalIdentity }, profiles, repo: null }
      },
      applyProfile: async (_cwd, profileId) => {
        localStorage.removeItem('demoIdentityMismatch')
        const profile = appSettings.identityProfiles.find((p) => p.id === profileId)
        return profile
          ? { name: profile.name, email: profile.email, source: 'local', profileId: null, remoteOwner: 'demo-dev' }
          : demoRepoIdentity(appSettings.identityProfiles)
      },
      githubSuggestion: async () => ({
        login: DEMO_USER.login,
        name: DEMO_USER.name,
        noreply: '1234567+demo-dev@users.noreply.github.com',
        emails: ['demo@example.com']
      })
    },
    aiLog: {
      list: async () => [...demoAiLog],
      record: async (entry) => {
        const full: AiActionEntry = { id: `demo-${Date.now()}`, at: new Date().toISOString(), ...entry }
        demoAiLog.unshift(full)
        return full
      },
      clear: async () => {
        demoAiLog.length = 0
      }
    },
    diagnostics: {
      run: async (cwd, includeGithub) => demoDiagnostics(cwd, includeGithub),
      fix: async (id, cwd, includeGithub) => {
        if (id === 'enableLongPaths') demoLongPaths = true
        return demoDiagnostics(cwd, includeGithub)
      }
    },
    settings: {
      get: async () => appSettings,
      setLastRepositoryPath: async (path) => {
        appSettings = { ...appSettings, lastRepositoryPath: path }
      },
      setAppSettings: async (partial) => {
        appSettings = { ...appSettings, ...partial }
        return appSettings
      },
      getSystemLocale: async () => resolveLocale(navigator.languages)
    },
    ai: {
      getSettings: async () => structuredClone(aiSettings),
      setSettings: async (settings) => {
        aiSettings = structuredClone(settings)
      },
      sendChatRequest: async () => ({
        content: 'ok',
        toolCalls: [],
        truncated: false
      }),
      listModels: async () => ['llama3.2', 'qwen2.5'],
      abortChatRequest: async () => undefined,
      detectHarnesses: async () => [],
      // Browser preview: a branch request comes back as a real pending tool
      // call so the approval card (and its approve/cancel buttons) can be
      // reviewed without an AI provider.
      sendToolAwareChatRequest: async (_config, _apiKey, messages) => {
        const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content ?? ''
        const branchMatch = /名为\s*([A-Za-z0-9._/-]+)\s*的分支/.exec(lastUser)
        if (branchMatch || /branch/i.test(lastUser)) {
          const branchName = branchMatch?.[1] ?? 'feature/agent-cards'
          return {
            ok: true,
            response: {
              content: `好的，我来新建分支 \`${branchName}\` 并切换过去，请确认：`,
              toolCalls: [
                {
                  id: 'demo-call-create-branch',
                  name: 'create_branch',
                  arguments: { branch_name: branchName, checkout: 'true' }
                }
              ],
              truncated: false
            }
          }
        }
        return {
          ok: true,
          response: {
            content: '这是浏览器预览模式，真实的 Git 操作请在桌面版中体验。',
            toolCalls: [],
            truncated: false
          }
        }
      }
    }
  }

  window.api = api
  window.assistantApi = api
  document.documentElement.dataset.browserPreview = 'true'
  console.info('[Gitloom] Browser preview stub active — Git/AI IPC is mocked.')
}

installBrowserApiStub()
