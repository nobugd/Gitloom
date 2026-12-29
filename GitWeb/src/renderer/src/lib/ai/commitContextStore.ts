/** Gather commit context from the repository the user actually has open. */
import { useRepoStore } from '../../store/repoStore'
import { buildLocalCommitContext, type CommitContext } from '../../../../shared/commitContext'

export async function collectLocalCommitContext(repoPath: string, diff: string): Promise<CommitContext> {
  const repo = useRepoStore.getState()
  const entries = repo.status?.entries ?? []
  let remoteUrl: string | null = null
  try {
    remoteUrl = await window.api.git.remoteUrl(repoPath, 'origin', false)
  } catch {
    remoteUrl = null
  }
  return buildLocalCommitContext({
    repoPath,
    status: repo.status,
    log: repo.log,
    staged: entries.filter((e) => e.index !== ' ' && e.index !== '?'),
    unstaged: entries.filter((e) => e.worktree !== ' '),
    diff,
    remoteName: remoteUrl ? 'origin' : null,
    remoteUrl
  })
}
