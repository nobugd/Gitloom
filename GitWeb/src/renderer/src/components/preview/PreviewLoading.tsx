import { Loader2 } from 'lucide-react'
import type { ReactNode } from 'react'

export function DiffLoading({ label, title }: { label: string; title: ReactNode }): JSX.Element {
  return (
    <div className="flex h-full flex-col" aria-busy="true">
      <div className="flex items-center gap-2 overflow-hidden border-b border-default-border px-3 py-2 font-mono text-caption">{title}</div>
      <div className="flex-1 transition-opacity delay-150 duration-0 starting:opacity-0"><PreviewLoading label={label} /></div>
    </div>
  )
}

export default function PreviewLoading({ label }: { label: string }): JSX.Element {
  return (
    <div className="flex h-full min-h-[160px] flex-1 items-center justify-center gap-2 text-caption text-tertiary-text">
      <Loader2 size={14} className="animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  )
}
