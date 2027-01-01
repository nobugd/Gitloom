import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type MouseEvent, type PointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'motion/react'
import { CornerDownRight, ListChecks, MessageSquare, MessageSquarePlus, Pin, PinOff, SlidersHorizontal, Smile, Trash2 } from 'lucide-react'
import { countPendingGates, useAiStore, type ChatUiMessage } from '../store/aiStore'
import { useRepoStore } from '../store/repoStore'
import { useT } from '../lib/i18n'
import { prefersReducedMotion } from '../lib/disintegrate'
import { openSettings } from '../lib/openAiSettings'
import { circleRevealFrames, SHEET_CLOSE_EASE, SHEET_EXPO, SHEET_SPRING } from '../lib/sheetReveal'
import { clampOrb, dropOrb, loadOrbPosition, ORB_HOME, saveOrbPosition, type Box, type OrbPosition } from '../lib/orbPosition'
import { GitinFace, useGitinLife, useGitinMood, useGitinStatus } from './Gitin'

const MENU_ITEM =
  'flex w-full items-center gap-2 rounded-sm px-2.5 py-[7px] text-left text-body text-primary-text transition-colors duration-75 hover:bg-hover-overlay focus-visible:bg-hover-overlay focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40'
const MENU_ITEM_DANGER =
  'flex w-full items-center gap-2 rounded-sm px-2.5 py-[7px] text-left text-body text-danger-red transition-colors duration-75 hover:bg-danger-red-soft focus-visible:bg-danger-red-soft focus-visible:outline-none disabled:pointer-events-none disabled:opacity-40'

/** How far the pointer must move before a press becomes a drag (and stops being a click). */
const DRAG_START = 4

/** The glide after a drop: .edge-orb[data-gliding]'s transform transition in global.css. */
const GLIDE_MS = 560

function lastReplyId(messages: ChatUiMessage[]): string | null {
  for (let i = messages.length - 1; i >= 0; i--) if (messages[i].role === 'assistant') return messages[i].id
  return null
}

type Measured = { area: Box; orb: Box }

/** The work area the orb moves in (its offset parent) and the orb's own size. */
function measure(orb: HTMLElement | null): Measured | null {
  const area = orb?.offsetParent
  if (!orb || !(area instanceof HTMLElement)) return null
  return { area: { width: area.clientWidth, height: area.clientHeight }, orb: { width: orb.offsetWidth, height: orb.offsetHeight } }
}

/** Where the orb is on screen now, mid-glide included: its transform is its distance from home. */
function shownPosition(orb: HTMLElement): OrbPosition {
  const { m41, m42 } = new DOMMatrixReadOnly(getComputedStyle(orb).transform)
  return { right: ORB_HOME.right - m41, bottom: ORB_HOME.bottom - m42 }
}

/** Puts the orb at `position` (home for null) straight on the element, as the style prop below also says. */
function place(orb: HTMLElement, position: OrbPosition | null): void {
  if (position) {
    orb.style.setProperty('--orb-right', `${position.right}px`)
    orb.style.setProperty('--orb-bottom', `${position.bottom}px`)
  } else {
    orb.style.removeProperty('--orb-right')
    orb.style.removeProperty('--orb-bottom')
  }
}

interface Props {
  /** The chat is open over the work (not pinned beside it). */
  open: boolean
  width: number
  label: string
  children: ReactNode
}

/**
 * Gitin in the work area while the chat is closed, and the sheet the chat opens
 * in, which grows out of it as a circle and folds back into it. Hovering does
 * nothing; a click opens it. Dragging moves it anywhere in the work area, and
 * it stays there; let go near its corner, it goes back home.
 */
export default function AssistantEdge({ open, width, label, children }: Props): JSX.Element {
  const t = useT().common
  const menuText = t.gitin.menu
  const panelOpen = useAiStore((s) => s.panelOpen)
  const setPanelOpen = useAiStore((s) => s.setPanelOpen)
  const floating = useAiStore((s) => s.floating)
  const setFloating = useAiStore((s) => s.setFloating)
  const clearChat = useAiStore((s) => s.clearChat)
  const hasMessages = useAiStore((s) => s.messages.length > 0)
  const isBusy = useAiStore((s) => s.isBusy)
  const pending = useAiStore((s) => countPendingGates(s.messages))
  const lastReply = useAiStore((s) => lastReplyId(s.messages))
  // null: its own corner, as the stylesheet places it.
  const [position, setPosition] = useState<OrbPosition | null>(loadOrbPosition)
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null)
  const [menuPos, setMenuPos] = useState<{ left: number; top: number }>({ left: 0, top: 0 })
  const menuRef = useRef<HTMLDivElement>(null)
  const [dragging, setDragging] = useState(false)
  // Let go: it glides to where it was dropped. Otherwise (a window resize) it follows at once.
  const [gliding, setGliding] = useState(false)
  // Ends the glide on time, not on transitionend: that never comes when the transition is cut
  // short (the chat opens and hides the orb mid-glide).
  const glideTimer = useRef<number | undefined>(undefined)
  function glide(on: boolean): void {
    window.clearTimeout(glideTimer.current)
    setGliding(on)
    if (on) glideTimer.current = window.setTimeout(() => setGliding(false), GLIDE_MS)
  }
  useLayoutEffect(() => () => window.clearTimeout(glideTimer.current), [])
  const [areaWidth, setAreaWidth] = useState(0)
  const [closing, setClosing] = useState(false)
  const [shownOpen, setShownOpen] = useState(open)
  const [seenReply, setSeenReply] = useState(lastReply)
  const sheetRef = useRef<HTMLElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const orbRef = useRef<HTMLButtonElement>(null)
  // One pointer at a time. The area is measured once when it is picked up, and the orb moves on the
  // element itself while it is carried: no layout read and no render on every pointer move.
  const drag = useRef<{ pointerId: number; x: number; y: number; from: OrbPosition; last: OrbPosition; moved: boolean; measured: Measured | null } | null>(
    null
  )
  // A drag must not turn into a click when the pointer lets go.
  const swallowClick = useRef(false)

  useGitinLife()

  // Closing folds the sheet back into the orb before it goes; pinning just swaps it for the docked panel.
  if (shownOpen !== open) {
    setShownOpen(open)
    if (open) {
      setClosing(false)
      setMenu(null)
    } else if (!panelOpen && !prefersReducedMotion()) setClosing(true)
  }
  // A reply counts as read once the chat has been open with it.
  if (panelOpen && seenReply !== lastReply) setSeenReply(lastReply)
  const mood = useGitinMood(!panelOpen && !isBusy && lastReply !== null && lastReply !== seenReply)
  // 推送和合并借用工作表情，保留助手的待确认、错误和未读提醒，不额外显示打字气泡。
  const working = useRepoStore((s) => s.pushActivity?.phase === 'pushing' || s.mergeActivity?.phase === 'merging')
  const face = working && (mood === 'idle' || mood === 'sleeping') ? 'working' : mood
  const status = useGitinStatus(face)

  useLayoutEffect(() => {
    if (!menu) return
    const el = menuRef.current
    if (!el) {
      setMenuPos({ left: menu.x, top: menu.y })
      return
    }
    const rect = el.getBoundingClientRect()
    const left = menu.x + rect.width > window.innerWidth - 8 ? menu.x - rect.width : menu.x
    const top = menu.y + rect.height > window.innerHeight - 8 ? menu.y - rect.height : menu.y
    setMenuPos({
      left: Math.max(8, Math.min(left, window.innerWidth - rect.width - 8)),
      top: Math.max(8, Math.min(top, window.innerHeight - rect.height - 8))
    })
  }, [menu])

  useEffect(() => {
    if (!menu) return
    function onPointerDown(event: globalThis.PointerEvent): void {
      if (menuRef.current?.contains(event.target as Node)) return
      setMenu(null)
    }
    function onKeyDown(event: KeyboardEvent): void {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      setMenu(null)
      orbRef.current?.focus({ preventScroll: true })
    }
    function onBlur(): void {
      setMenu(null)
    }
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', onKeyDown, true)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', onKeyDown, true)
      window.removeEventListener('blur', onBlur)
    }
  }, [menu])

  function onContextMenu(e: MouseEvent<HTMLButtonElement>): void {
    e.preventDefault()
    e.stopPropagation()
    setMenu({ x: e.clientX, y: e.clientY })
  }

  function resetOrbHome(): void {
    setMenu(null)
    const orb = orbRef.current
    if (orb) place(orb, null)
    if (position) glide(true)
    setPosition(null)
    saveOrbPosition(null)
  }

  // A smaller window (or a wider pinned chat) must not leave it outside the work area, from the first frame on.
  useLayoutEffect(() => {
    function keepInside(): void {
      const measured = measure(orbRef.current)
      if (!measured) return
      setAreaWidth(measured.area.width)
      // While carried it is where the pointer is: a new saved position would put the style prop's
      // over it mid-drag. The drop measures the area again and keeps it inside.
      if (drag.current?.moved) return
      // A resize moves it at once, even halfway through the glide after a drop (glide(false), with only stable refs and setters).
      window.clearTimeout(glideTimer.current)
      setGliding(false)
      setPosition((p) => (p ? clampOrb(p, measured.area, measured.orb) : p))
    }
    keepInside()
    const area = orbRef.current?.offsetParent
    const observer = new ResizeObserver(keepInside)
    if (area) observer.observe(area)
    return () => observer.disconnect()
  }, [])

  useLayoutEffect(() => {
    if (!open) return
    const sheet = sheetRef.current
    if (!sheet || prefersReducedMotion()) return
    sheet.animate(circleRevealFrames(sheet, orbRef.current), { duration: 620, easing: SHEET_SPRING })
    contentRef.current?.animate([{ opacity: 0, transform: 'translateX(18px)' }, { opacity: 1, transform: 'none' }], {
      duration: 380,
      delay: 180,
      easing: SHEET_EXPO,
      fill: 'backwards'
    })
  }, [open])

  useLayoutEffect(() => {
    if (!closing) return
    const sheet = sheetRef.current
    if (!sheet) {
      setClosing(false)
      return
    }
    const [shut, full] = circleRevealFrames(sheet, orbRef.current)
    contentRef.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, easing: 'ease-out', fill: 'forwards' })
    const fold = sheet.animate([full, shut], { duration: 460, easing: SHEET_CLOSE_EASE, fill: 'forwards' })
    let live = true
    fold.finished.then(
      () => live && setClosing(false),
      () => undefined
    )
    return () => {
      live = false
      fold.cancel()
    }
  }, [closing])

  function onPointerDown(e: PointerEvent<HTMLButtonElement>): void {
    if (e.button !== 0 || drag.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    // From where it is seen, even halfway through a glide back home.
    const from = shownPosition(e.currentTarget)
    drag.current = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, from, last: from, moved: false, measured: measure(e.currentTarget) }
    // A new press starts clean, whatever an earlier one left armed.
    swallowClick.current = false
  }

  function onPointerMove(e: PointerEvent<HTMLButtonElement>): void {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    const dx = e.clientX - d.x
    const dy = e.clientY - d.y
    if (!d.moved) {
      if (Math.hypot(dx, dy) < DRAG_START) return
      d.moved = true
      setDragging(true)
      glide(false)
    }
    const next = { right: d.from.right - dx, bottom: d.from.bottom - dy }
    d.last = d.measured ? clampOrb(next, d.measured.area, d.measured.orb) : next
    place(e.currentTarget, d.last)
  }

  /**
   * Let go (`dropped`), it stays where it is and is remembered. Cancelled by the system, or
   * the pointer lost without a release, it goes back to where it was picked up and nothing is saved.
   */
  function onPointerEnd(e: PointerEvent<HTMLButtonElement>, dropped: boolean): void {
    const d = drag.current
    if (!d || e.pointerId !== d.pointerId) return
    drag.current = null
    // pointercancel is never followed by a click to swallow.
    swallowClick.current = d.moved && dropped
    setDragging(false)
    if (!d.moved) return
    // Measured again: the window may have changed size while it was carried.
    const measured = measure(e.currentTarget) ?? d.measured
    const placed = !dropped ? position : measured ? dropOrb(d.last, measured.area, measured.orb) : d.last
    const target = placed ?? ORB_HOME
    // The element and the state say the same from here on, so the style prop below takes over cleanly.
    place(e.currentTarget, placed)
    // A glide only when it has somewhere to go: with no move, no transitionend would ever end it.
    if (target.right !== d.last.right || target.bottom !== d.last.bottom) glide(true)
    setPosition(placed)
    if (dropped) saveOrbPosition(placed)
  }

  return (
    <>
      <button
        ref={orbRef}
        type="button"
        className="edge-orb"
        data-dragging={dragging || undefined}
        data-gliding={gliding || undefined}
        // In the left half, the typing bubble goes on its right, inside the area.
        data-side={position && areaWidth > 0 && position.right > areaWidth / 2 ? 'left' : undefined}
        data-hidden={panelOpen || closing || undefined}
        tabIndex={panelOpen ? -1 : 0}
        // Hidden while the chat is open: out of the focus order and of screen readers.
        inert={panelOpen || closing || undefined}
        style={(position ? { '--orb-right': `${position.right}px`, '--orb-bottom': `${position.bottom}px` } : {}) as CSSProperties}
        aria-label={`${t.gitin.name}: ${status} · ${t.openAiChat}`}
        onPointerDown={(e) => {
          if (menu) setMenu(null)
          onPointerDown(e)
        }}
        onPointerMove={onPointerMove}
        onPointerUp={(e) => onPointerEnd(e, true)}
        onPointerCancel={(e) => onPointerEnd(e, false)}
        // After a release the drag is already over; without one (the capture taken away), it is undone.
        onLostPointerCapture={(e) => onPointerEnd(e, false)}
        onContextMenu={onContextMenu}
        onClick={() => {
          if (swallowClick.current) swallowClick.current = false
          else setPanelOpen(true)
        }}
      >
        <GitinFace
          mood={face}
          gaze
          live
          happy={dragging}
          handoverSide={position && areaWidth > 0 && position.right > areaWidth / 2 ? 'right' : 'left'}
        />
        {mood === 'working' && (
          <span className="gitin-typing" aria-hidden>
            <span />
            <span />
            <span />
          </span>
        )}
        {pending > 0 && <span className="edge-count">{pending}</span>}
      </button>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {menu && !panelOpen && (
              <m.div
                ref={menuRef}
                role="menu"
                aria-label={t.gitin.name}
                initial={prefersReducedMotion() ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 4 }}
                animate={prefersReducedMotion() ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
                exit={prefersReducedMotion() ? { opacity: 0 } : { opacity: 0, scale: 0.97, y: 2 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                style={{ left: menuPos.left, top: menuPos.top }}
                className="fixed z-[80] min-w-[196px] rounded-md border border-default-border bg-obsidian-panel p-1 shadow-floating"
                onContextMenu={(e) => e.preventDefault()}
              >
                <button
                  type="button"
                  role="menuitem"
                  className={MENU_ITEM}
                  onClick={() => {
                    setMenu(null)
                    setPanelOpen(true)
                  }}
                >
                  <MessageSquare size={14} className="shrink-0 text-command-blue" aria-hidden />
                  <span>{menuText.openChat}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={MENU_ITEM}
                  disabled={pending > 0}
                  onClick={() => {
                    setMenu(null)
                    clearChat()
                    setPanelOpen(true)
                  }}
                >
                  <MessageSquarePlus size={14} className="shrink-0 text-secondary-text" aria-hidden />
                  <span>{menuText.newChat}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={MENU_ITEM}
                  onClick={() => {
                    setMenu(null)
                    setFloating(!floating)
                    setPanelOpen(true)
                  }}
                >
                  {floating ? (
                    <Pin size={14} className="shrink-0 text-secondary-text" aria-hidden />
                  ) : (
                    <PinOff size={14} className="shrink-0 text-secondary-text" aria-hidden />
                  )}
                  <span>{floating ? menuText.dockChat : menuText.floatChat}</span>
                </button>

                <hr className="my-1 h-px border-0 bg-default-border" />

                <button
                  type="button"
                  role="menuitem"
                  className={MENU_ITEM}
                  onClick={() => {
                    setMenu(null)
                    openSettings('gitin')
                  }}
                >
                  <Smile size={14} className="shrink-0 text-secondary-text" aria-hidden />
                  <span>{menuText.customizeLook}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={MENU_ITEM}
                  onClick={() => {
                    setMenu(null)
                    openSettings('ai')
                  }}
                >
                  <SlidersHorizontal size={14} className="shrink-0 text-secondary-text" aria-hidden />
                  <span>{menuText.aiSettings}</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  className={MENU_ITEM}
                  onClick={() => {
                    setMenu(null)
                    openSettings('aiRules')
                  }}
                >
                  <ListChecks size={14} className="shrink-0 text-secondary-text" aria-hidden />
                  <span>{menuText.aiRules}</span>
                </button>

                {(position !== null || hasMessages) && <hr className="my-1 h-px border-0 bg-default-border" />}

                {position !== null && (
                  <button type="button" role="menuitem" className={MENU_ITEM} onClick={resetOrbHome}>
                    <CornerDownRight size={14} className="shrink-0 text-secondary-text" aria-hidden />
                    <span>{menuText.resetPosition}</span>
                  </button>
                )}
                {hasMessages && (
                  <button
                    type="button"
                    role="menuitem"
                    className={MENU_ITEM_DANGER}
                    disabled={pending > 0}
                    onClick={() => {
                      setMenu(null)
                      clearChat()
                    }}
                  >
                    <Trash2 size={14} className="shrink-0" aria-hidden />
                    <span>{menuText.clearChat}</span>
                  </button>
                )}
              </m.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {(open || closing) && (
        <aside ref={sheetRef} className="assistant-sheet" style={{ width }} aria-label={label}>
          <div ref={contentRef} className="assistant-sheet-content">
            {children}
          </div>
        </aside>
      )}
    </>
  )
}
