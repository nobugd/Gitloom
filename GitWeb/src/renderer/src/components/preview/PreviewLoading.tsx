import { Loader2 } from 'lucide-react'

export default function PreviewLoading({ label }: { label: string }): JSX.Element {
  return (
    <div className="flex h-full min-h-[160px] flex-1 items-center justify-center gap-2 text-caption text-tertiary-text">
      <Loader2 size={14} className="animate-spin" aria-hidden />
      <span>{label}</span>
    </div>
  )
}
