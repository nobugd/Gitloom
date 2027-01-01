import { useEffect, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m, type TargetAndTransition } from 'motion/react'
import { AlertTriangle, Check, Loader2, X } from 'lucide-react'
import { useT } from '../lib/i18n'
import { basename } from '../lib/path'
import { useRepoStore } from '../store/repoStore'

// 弹窗收起和胶囊跟随共用视口坐标。助手隐藏时留出顶部工具栏，靠边时保证长分支名仍在窗口内。
function progressCenter(pill: HTMLDivElement | null) {
  const orb = document.querySelector('.edge-orb:not([data-hidden])')?.getBoundingClientRect()
  if (!orb?.width) return { x: window.innerWidth / 2, y: Math.max(76, window.innerHeight * 0.2) }
  const margin = (pill?.offsetWidth ?? 0) / 2 + 12
  const gap = (pill?.offsetHeight ?? 36) / 2 + 10
  return {
    x: Math.max(margin, Math.min(window.innerWidth - margin, orb.left + orb.width / 2)),
    y: orb.top >= gap * 2 ? orb.top - gap : orb.bottom + gap
  }
}

// 两种确认框共用收起轨迹。取消时只淡出，不向助手发送任务。
export function collapseToProgress(dialog: HTMLDivElement | null, launch: boolean): TargetAndTransition {
  if (!launch || !dialog) return { opacity: 0, y: -10, scale: 0.985 }
  const pill = document.querySelector<HTMLDivElement>('[data-git-progress]')
  const { x, y } = progressCenter(pill)
  return {
    x: x - dialog.offsetLeft - dialog.offsetWidth / 2,
    y: y - dialog.offsetTop - dialog.offsetHeight / 2,
    scaleX: (pill?.offsetWidth || 240) / dialog.offsetWidth,
    scaleY: 36 / dialog.offsetHeight, borderRadius: 40,
    transition: { duration: 0.24, ease: [0.32, 0, 0.2, 1] }
  }
}

function ProgressPill({ field }: { field: 'pushActivity' | 'mergeActivity' }): JSX.Element | null {
  const activity = useRepoStore((s) => s[field])
  const currentRepoPath = useRepoStore((s) => s.currentRepoPath)
  const { common, topBar: { pushSheet }, pullRequests } = useT()
  useEffect(() => {
    if (activity?.phase !== 'done') return
    const timer = window.setTimeout(() => {
      if (useRepoStore.getState()[field] === activity) useRepoStore.setState({ [field]: null })
    }, 1800)
    return () => window.clearTimeout(timer)
  }, [activity, field])
  if (!activity) return null
  const { phase, target, error } = activity
  const running = phase === 'merging' || phase === 'pushing'
  const label = phase === 'failed' ? `${target} · ${error}`
    : field === 'mergeActivity' ? `${running ? pullRequests.merging : pullRequests.merged} ${target}`
    : running ? pushSheet.pushingTo(target) : pushSheet.pushedTo(target)
  return (
    <div role={phase === 'failed' ? 'alert' : 'status'} aria-atomic="true"
      className="relative flex h-9 max-w-[min(80vw,480px)] items-center gap-2 overflow-hidden rounded-pill border border-default-border bg-obsidian-panel px-3.5 text-caption font-medium text-primary-text shadow-floating">
      {running ? <Loader2 size={14} className="shrink-0 animate-spin text-command-blue" aria-hidden />
        : phase === 'done' ? <Check size={14} className="shrink-0 text-success-green" aria-hidden />
        : <AlertTriangle size={14} className="shrink-0 text-danger-red" aria-hidden />}
      <span className={error ? 'pointer-events-auto truncate' : 'truncate'} title={error}>
        {activity.repoPath !== currentRepoPath && `${basename(activity.repoPath)} · `}
        {label}
      </span>
      {running && <span className="push-track-beam" aria-hidden />}
      {phase === 'failed' && (
        <button type="button" className="btn-ghost pointer-events-auto size-6 shrink-0 px-0" title={common.close}
          aria-label={common.close} onClick={() => useRepoStore.setState({ [field]: null })}><X size={13} aria-hidden /></button>
      )}
    </div>
  )
}

// 跨仓库任务可能同时存在，统一定位并纵向排列，避免胶囊相互遮挡。
export function GitProgress(): JSX.Element {
  const visible = useRepoStore((s) => Boolean(s.pushActivity || s.mergeActivity))
  const pill = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (!visible) return
    // 拖动和回弹都通过 transform 完成，尺寸监听捕获不到。只在胶囊存在时更新位置，不触发 React 重绘。
    let frame: number
    const follow = () => {
      const el = pill.current
      if (!el) return
      const { x, y } = progressCenter(el)
      el.style.translate = `calc(${x}px - 50%) calc(${y}px - 50%)`
      frame = requestAnimationFrame(follow)
    }
    follow()
    return () => cancelAnimationFrame(frame)
  }, [visible])
  return createPortal(
    <AnimatePresence>
      {visible && (
        <m.div data-git-progress ref={pill} className="pointer-events-none fixed left-0 top-0 z-40 flex w-max flex-col items-center gap-2"
          initial={{ opacity: 0, y: -10, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 5 }} transition={{ duration: 0.16, ease: 'easeOut' }}>
          <ProgressPill field="pushActivity" />
          <ProgressPill field="mergeActivity" />
        </m.div>
      )}
    </AnimatePresence>,
    document.body
  )
}
