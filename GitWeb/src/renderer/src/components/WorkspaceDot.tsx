import { workspaceColorVar } from '../lib/workspaces'

export default function WorkspaceDot({ color }: { color?: string | null }): JSX.Element {
  return <span aria-hidden className="size-2 shrink-0 rounded-full bg-tertiary-text"
    style={{ backgroundColor: workspaceColorVar(color) ?? undefined }} />
}
