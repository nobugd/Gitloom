/** Gather commit context from the repository the user actually has open. */
import { useRepoStore } from '../../store/repoStore'
import { resolveHosting } from '../projectHosting'
import { buildLocalCommitContext, type CommitContext } from '../../../../shared/commitContext'

export async function collectLocalCommitContext(repoPath: string, diff: string): Promise<CommitContext> {
  const repo = useRepoStore.getState()
  const entries = repo.currentRepoPath === repoPath ? repo.status?.entries ?? [] : []
  const origin = await window.api.git.remoteUrl(repoPath, 'origin', false).catch(() => null)
  // Transport URLs can contain a username, password or token. Only send the project address.
  const remoteUrl = resolveHosting(origin).webUrl
  return buildLocalCommitContext({
    repoPath,
    status: repo.currentRepoPath === repoPath ? repo.status : null,
    log: repo.currentRepoPath === repoPath ? repo.log : [],
    staged: entries.filter((e) => e.index !== ' ' && e.index !== '?'),
    // New untracked files are not part of an auto-staged commit.
    unstaged: entries.filter((e) => e.index !== '?' && e.worktree !== ' '),
    diff,
    remoteName: remoteUrl ? 'origin' : null,
    remoteUrl
  })
}
