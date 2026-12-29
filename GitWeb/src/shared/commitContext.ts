/** Local, provider-independent Git context for commit-message generation. */
import type { RepoStatus, StatusEntry } from './git'

export interface CommitContext {
  repoPath: string
  branch: string
  statusLines: string
  diff: string
  /** Short local history, newest first, from `git log`. */
  recentCommits: string[]
  /** Remote configured in this repository (any host, not just GitHub). */
  remoteName: string | null
  remoteUrl: string | null
}

function formatEntries(entries: readonly StatusEntry[]): string {
  return entries.map((e) => `${e.index}${e.worktree} ${e.path}`).join('\n')
}

/** Build a generic Git context from the app's own repository state; no host API. */
export function buildLocalCommitContext(input: {
  repoPath: string
  status: RepoStatus | null
  log: readonly { shortHash: string; summary: string }[]
  staged: readonly StatusEntry[]
  unstaged: readonly StatusEntry[]
  diff: string
  remoteUrl?: string | null
  remoteName?: string | null
}): CommitContext {
  const { status, staged, unstaged } = input
  const entries = staged.length ? staged : unstaged
  return {
    repoPath: input.repoPath,
    branch: status?.branch ?? '?',
    statusLines: formatEntries(entries),
    diff: input.diff,
    recentCommits: input.log.slice(0, 5).map((c) => `${c.shortHash} ${c.summary}`),
    remoteName: input.remoteName ?? null,
    remoteUrl: input.remoteUrl ?? null
  }
}

/** Render the context as a stable, host-neutral AI prompt section. */
export function formatLocalCommitContext(context: CommitContext, maxDiffChars: number): string {
  const lines = [
    `Repository: ${context.repoPath}`,
    `Branch: ${context.branch}`,
    `Status:\n${context.statusLines || '(no staged files listed)'}`
  ]
  if (context.remoteName && context.remoteUrl) {
    lines.push(`Remote (${context.remoteName}): ${context.remoteUrl}`)
  }
  if (context.recentCommits.length) {
    lines.push(`Recent local commits:\n${context.recentCommits.join('\n')}`)
  }
  const diff = context.diff.slice(0, maxDiffChars)
  lines.push(`Git diff (local):\n${diff || '(empty diff)'}`)
  return lines.join('\n\n')
}
