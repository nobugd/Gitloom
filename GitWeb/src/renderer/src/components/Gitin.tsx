import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { create } from 'zustand'
import { countPendingGates, useAiStore } from '../store/aiStore'
import { useRepoStore } from '../store/repoStore'
import { useAppSettingsStore } from '../store/appSettingsStore'
import { type GitinLook } from '../../../shared/settings'
import {
  getShiftDayKey,
  isRandomShiftDue,
  nextShiftTickDelayMs,
  pickRandomGitinLook,
  resolveActiveGitinAppearance,
  type GitinAppearance
} from '../../../shared/gitinShift'
import { useT } from '../lib/i18n'
import { prefersReducedMotion } from '../lib/disintegrate'
import { gitinReaction, type GitinReaction } from '../lib/gitinReactions'
import BloubFace, { bloubPalette, bloubShape, useBloubTheme, type GitinMaterial } from './BloubFace'

/**
 * Gitin (said "guitin") is the assistant's face: a dark glass orb with two lit
 * eyes. Friendly, warm and welcoming, it shows what the assistant is really doing:
 * - sleeping: nobody touched mouse or keyboard for a minute;
 * - idle: awake, eyes on the pointer (or the field being typed in), glancing around now and then;
 * - thinking: waiting on the model;
 * - working: running a tool;
 * - idea: a reply arrived while the chat was closed and was not read yet;
 * - pending: an approval is waiting on the user;
 * - error: the last turn failed.
 * Awake, it has a life of its own: now and then a gesture (a wink, a yawn, a
 * curious tilt, a hop, a hummed tune…), all with its eyes and body, and it reacts to you — leans in while
 * you type, nods glad when a reply lands, giggles when poked, melts at praise,
 * gets shy at a complaint, proud when a change works, grumpy when it fails,
 * down when you turn it down.
 * It talks only in its chat messages: no status text, no bubbles over the work.
 */
export type GitinMood = 'sleeping' | 'idle' | 'thinking' | 'working' | 'idea' | 'pending' | 'error'

const SLEEP_AFTER = 60_000
/** How long Gitin cheers after a commit or a push. */
const CHEER_MS = 1800
/** The confetti it throws when it cheers: where each piece lands (px), its colour, its delay (ms). */
const CONFETTI = Array.from({ length: 12 }, (_, i) => {
  const angle = (i / 12) * Math.PI * 2 + (i % 2 ? 0.18 : -0.12)
  const reach = 34 + (i % 3) * 7
  return {
    dx: Math.round(Math.cos(angle) * reach),
    dy: Math.round(Math.sin(angle) * reach - 10),
    color: ['#ffd166', '#06d6a0', '#4cc9f0', '#f78fb3', '#c3a6ff', '#ff9f43'][i % 6],
    // Thrown as it takes off, a few at a time.
    delay: 320 + (i % 4) * 30
  }
})
/** How far the eyes travel when looking around, in px at the base size. */
const LOOK_X = 4
const LOOK_Y = 3
/** The face is drawn at this size and zoomed to the size asked for. */
const BASE_SIZE = 52

/** Gitin's own gestures (CSS: .gitin[data-quirk]), each with how long it lasts in ms. */
const QUIRKS = {
  wink: 900,
  yawn: 1900,
  curious: 1700,
  scan: 2200,
  hop: 1000,
  roll: 1100,
  stretch: 1500,
  surprise: 1500,
  hum: 2600,
  nod: 900,
  pleased: 1100,
  giggle: 1300,
  proud: 1900,
  pout: 1900,
  sad: 1700,
  love: 1900,
  sorry: 2200
} as const satisfies Record<string, number> & Record<GitinReaction, number>
type Quirk = keyof typeof QUIRKS
/** What it does on its own, by mood; any other mood keeps to its own animation. */
const IDLE_QUIRKS: Partial<Record<GitinMood, Quirk[]>> = {
  idle: ['wink', 'yawn', 'curious', 'scan', 'hop', 'roll', 'stretch', 'surprise', 'hum', 'nod'],
  thinking: ['curious', 'scan']
}
/** Seconds between two gestures of its own: somewhere in this range, so it never feels scheduled. */
const QUIRK_EVERY: [number, number] = [7, 16]
/** The same while it waits for you to go on writing: livelier. */
const QUIRK_EVERY_WAITING: [number, number] = [2.5, 5]
/** The face at rest between two gestures, in ms. */
const QUIRK_REST = 260
/** Typing stopped this long (ms): it looks at you and starts playing. */
const TYPING_PAUSE = 2500
/** How far (px) a point must be for the eyes to reach the edge on that axis. */
const LOOK_REACH = 220

let measure: CanvasRenderingContext2D | null = null
/** Where the caret is on screen, near enough to look at: lines and wrapping measured with the field's font. */
function caretPoint(field: HTMLTextAreaElement | HTMLInputElement): { x: number; y: number } {
  const r = field.getBoundingClientRect()
  const cs = getComputedStyle(field)
  measure ??= document.createElement('canvas').getContext('2d')
  const padLeft = parseFloat(cs.paddingLeft) || 0
  const padTop = parseFloat(cs.paddingTop) || 0
  const inner = Math.max(1, field.clientWidth - padLeft - (parseFloat(cs.paddingRight) || 0))
  const lineHeight = parseFloat(cs.lineHeight) || (parseFloat(cs.fontSize) || 14) * 1.4
  if (!measure) return { x: r.left + r.width / 2, y: r.top + r.height / 2 }
  measure.font = cs.font
  const lines = field.value.slice(0, field.selectionStart ?? field.value.length).split('\n')
  let row = 0
  for (const line of lines.slice(0, -1)) row += Math.max(1, Math.ceil(measure.measureText(line).width / inner))
  const width = measure.measureText(lines.at(-1) ?? '').width
  row += Math.floor(width / inner)
  return {
    x: Math.min(r.right, r.left + padLeft + (width % inner) - field.scrollLeft),
    y: Math.min(r.bottom, Math.max(r.top, r.top + padTop + (row + 0.5) * lineHeight - field.scrollTop))
  }
}

/** Duration of the dual-character interactive shift handover animation (ms). */
export const HANDOVER_MS = 2400

export const HANDOVER_STYLES = ['highfive', 'leapfrog', 'orbit', 'bow'] as const
export type HandoverStyle = (typeof HANDOVER_STYLES)[number]

const HANDOVER_SPARKS = Array.from({ length: 8 }, (_, i) => {
  const angle = (i / 8) * Math.PI * 2 + 0.35
  const reach = 24 + (i % 2) * 10
  return {
    dx: Math.round(Math.cos(angle) * reach),
    dy: Math.round(Math.sin(angle) * reach - 4),
    color: ['#ffd166', '#4cc9f0', '#06d6a0', '#f78fb3', '#c3a6ff', '#ff9f43'][i % 6],
    delay: 860 + (i % 4) * 35
  }
})

export interface GitinHandoverState {
  id: number
  from: GitinAppearance
  to: GitinAppearance
  style: HandoverStyle
}

let lastHandoverStyle: HandoverStyle | null = null

/** Picks a varied handover animation style, never repeating the immediately previous one. */
export function pickHandoverStyle(exclude: HandoverStyle | null = lastHandoverStyle): HandoverStyle {
  const pool = HANDOVER_STYLES.filter((style) => style !== exclude)
  const chosen = pool[Math.floor(Math.random() * pool.length)] ?? HANDOVER_STYLES[0]
  lastHandoverStyle = chosen
  return chosen
}

interface GitinLife {
  asleep: boolean
  /** Just woke up: the eyes spring open. */
  waking: boolean
  /** A commit or a push just landed. */
  cheering: boolean
  /** Currently on-duty look/material (resolved from fixed / schedule / random). */
  activeLook: GitinLook | null
  activeMaterial: GitinMaterial | null
  /** Active interactive handover transition between outgoing and incoming Gitin. */
  handover: GitinHandoverState | null
}

export const useGitin = create<GitinLife>(() => ({
  asleep: false,
  waking: false,
  cheering: false,
  activeLook: null,
  activeMaterial: null,
  handover: null
}))

let handoverSeq = 0
let handoverTimer = 0

/** Creates a handover state payload with a fresh ID and non-repeating animation style. */
export function createGitinHandover(from: GitinAppearance, to: GitinAppearance): GitinHandoverState {
  return { id: ++handoverSeq, from, to, style: pickHandoverStyle() }
}

/** Plays the interactive shift handover animation between `from` and `to`. */
export function triggerGitinHandover(from: GitinAppearance, to: GitinAppearance): void {
  window.clearTimeout(handoverTimer)
  if (prefersReducedMotion()) {
    useGitin.setState({ activeLook: to.look, activeMaterial: to.material, handover: null })
    return
  }
  const nextHandover = createGitinHandover(from, to)
  useGitin.setState({
    activeLook: to.look,
    activeMaterial: to.material,
    handover: nextHandover
  })
  handoverTimer = window.setTimeout(() => {
    if (useGitin.getState().handover?.id === nextHandover.id) {
      useGitin.setState({ handover: null })
    }
  }, HANDOVER_MS)
}

/** Immediately rolls a random look different from the current one and triggers a live handover. */
export async function rollRandomGitinShift(): Promise<void> {
  const store = useAppSettingsStore.getState()
  const settings = store.settings
  if (!settings) return
  const current = resolveActiveGitinAppearance(settings, new Date())
  const nextLook = pickRandomGitinLook(current.look)
  const next: GitinAppearance = { look: nextLook, material: settings.gitinMaterial }
  const todayKey = getShiftDayKey(new Date())
  triggerGitinHandover(current, next)
  await store.updateSettings({ gitinRandomLook: nextLook, gitinRandomLastDate: todayKey })
}

/**
 * Keeps Gitin's active appearance synchronized with scheduled shifts and 07:00
 * random rotations, playing the handover choreography whenever a shift changes.
 * Mount once at app root.
 */
export function useGitinShiftSync(): void {
  const settings = useAppSettingsStore((s) => s.settings)
  const updateSettings = useAppSettingsStore((s) => s.updateSettings)
  const initializedRef = useRef(false)
  const prevModeRef = useRef<string | null>(null)
  const prevAppearanceRef = useRef<GitinAppearance | null>(null)
  const rollingDayRef = useRef<string | null>(null)
  const startupHandoverTimer = useRef(0)

  useEffect(() => {
    if (!settings) return
    const currentSettings = settings
    let disposed = false
    let tickTimer = 0

    function evaluate(source: 'settings' | 'tick'): void {
      if (disposed) return
      const now = new Date()
      const mode = currentSettings.gitinShiftMode

      if (mode === 'random') {
        const todayKey = getShiftDayKey(now)
        const currentLook = currentSettings.gitinRandomLook ?? currentSettings.gitinLook
        const currentAppearance: GitinAppearance = { look: currentLook, material: currentSettings.gitinMaterial }

        // First time entering random mode (no saved date yet): anchor today without a surprise jump.
        if (!currentSettings.gitinRandomLastDate) {
          useGitin.setState({ activeLook: currentAppearance.look, activeMaterial: currentAppearance.material })
          prevAppearanceRef.current = currentAppearance
          prevModeRef.current = mode
          initializedRef.current = true
          if (rollingDayRef.current !== `seed:${todayKey}`) {
            rollingDayRef.current = `seed:${todayKey}`
            void updateSettings({ gitinRandomLook: currentLook, gitinRandomLastDate: todayKey })
          }
          return
        }

        // Due at 07:00 (or first launch after 07:00 on a due day): pick a new look and hand over.
        if (isRandomShiftDue(currentSettings.gitinRandomLastDate, currentSettings.gitinRandomIntervalDays, now)) {
          if (rollingDayRef.current === todayKey) return
          rollingDayRef.current = todayKey
          const nextLook = pickRandomGitinLook(currentLook)
          const nextAppearance: GitinAppearance = { look: nextLook, material: currentSettings.gitinMaterial }
          const firstMount = !initializedRef.current
          initializedRef.current = true
          prevModeRef.current = mode
          prevAppearanceRef.current = nextAppearance
          if (firstMount) {
            // Let the orb finish its entrance before starting the morning handover so the user sees it.
            useGitin.setState({ activeLook: currentAppearance.look, activeMaterial: currentAppearance.material })
            window.clearTimeout(startupHandoverTimer.current)
            startupHandoverTimer.current = window.setTimeout(() => {
              if (!disposed) triggerGitinHandover(currentAppearance, nextAppearance)
            }, 700)
          } else {
            triggerGitinHandover(currentAppearance, nextAppearance)
          }
          void updateSettings({ gitinRandomLook: nextLook, gitinRandomLastDate: todayKey })
          return
        }

        useGitin.setState({ activeLook: currentAppearance.look, activeMaterial: currentAppearance.material })
        prevAppearanceRef.current = currentAppearance
        prevModeRef.current = mode
        initializedRef.current = true
        return
      }

      const desired = resolveActiveGitinAppearance(currentSettings, now)
      const prev = prevAppearanceRef.current
      const prevMode = prevModeRef.current
      const changed = prev !== null && (prev.look !== desired.look || prev.material !== desired.material)

      if (mode === 'schedule' && changed && (source === 'tick' || (prevMode !== null && prevMode !== 'schedule'))) {
        triggerGitinHandover(prev, desired)
      } else {
        useGitin.setState({ activeLook: desired.look, activeMaterial: desired.material })
      }
      prevAppearanceRef.current = desired
      prevModeRef.current = mode
      initializedRef.current = true
    }

    function scheduleNext(): void {
      window.clearTimeout(tickTimer)
      if (currentSettings.gitinShiftMode === 'off') return
      const delay = nextShiftTickDelayMs(currentSettings.gitinShiftMode, currentSettings.gitinShifts, new Date())
      tickTimer = window.setTimeout(() => {
        evaluate('tick')
        scheduleNext()
      }, delay)
    }

    evaluate('settings')
    scheduleNext()

    function onWake(): void {
      if (document.visibilityState === 'hidden') return
      evaluate('tick')
      scheduleNext()
    }
    window.addEventListener('focus', onWake)
    document.addEventListener('visibilitychange', onWake)

    return () => {
      disposed = true
      window.clearTimeout(tickTimer)
      window.clearTimeout(startupHandoverTimer.current)
      window.removeEventListener('focus', onWake)
      document.removeEventListener('visibilitychange', onWake)
    }
  }, [settings, updateSettings])
}

/**
 * Gitin's life outside any one face: dozing off when nothing happens, waking up
 * glad, cheering a commit or a push on the branch being worked on. Mount once.
 */
export function useGitinLife(): void {
  // The branch being worked on and how many commits it has to push: one more is
  // a commit just made, back to none is a push just done.
  const branchKey = useRepoStore((s) => (s.currentRepoPath && s.status?.branch ? `${s.currentRepoPath}\n${s.status.branch}` : null))
  const ahead = useRepoStore((s) => s.status?.ahead ?? 0)
  const lastAhead = useRef({ branchKey, ahead })

  useEffect(() => {
    let last = Date.now()
    let wakeTimer = 0
    function wake(): void {
      last = Date.now()
      if (!useGitin.getState().asleep) return
      useGitin.setState({ asleep: false, waking: true })
      window.clearTimeout(wakeTimer)
      wakeTimer = window.setTimeout(() => useGitin.setState({ waking: false }), 900)
    }
    const tick = window.setInterval(() => {
      if (!useGitin.getState().asleep && Date.now() - last > SLEEP_AFTER) useGitin.setState({ asleep: true })
    }, 2500)
    window.addEventListener('pointermove', wake, { passive: true })
    window.addEventListener('pointerdown', wake, { passive: true })
    window.addEventListener('keydown', wake, { passive: true })
    return () => {
      window.clearInterval(tick)
      window.clearTimeout(wakeTimer)
      window.removeEventListener('pointermove', wake)
      window.removeEventListener('pointerdown', wake)
      window.removeEventListener('keydown', wake)
    }
  }, [])

  useEffect(() => {
    const before = lastAhead.current
    lastAhead.current = { branchKey, ahead }
    if (!branchKey || before.branchKey !== branchKey) return
    const committed = ahead === before.ahead + 1
    const pushed = before.ahead > 0 && ahead === 0
    if (!committed && !pushed) return
    useGitin.setState({ cheering: true })
    const done = window.setTimeout(() => useGitin.setState({ cheering: false }), CHEER_MS)
    return () => {
      window.clearTimeout(done)
      useGitin.setState({ cheering: false })
    }
  }, [branchKey, ahead])
}

export function useGitinMood(unread = false): GitinMood {
  const pending = useAiStore((s) => countPendingGates(s.messages))
  const failed = useAiStore((s) => s.error !== null)
  const phase = useAiStore((s) => s.phase)
  const isBusy = useAiStore((s) => s.isBusy)
  const asleep = useGitin((s) => s.asleep)
  if (pending > 0) return 'pending'
  if (failed) return 'error'
  if (phase === 'executing') return 'working'
  if (isBusy) return 'thinking'
  if (unread) return 'idea'
  return asleep ? 'sleeping' : 'idle'
}

/** What Gitin is doing, in words — for screen readers only; on screen it shows on its face. */
export function useGitinStatus(mood: GitinMood): string {
  const t = useT().common.gitin.status
  const pending = useAiStore((s) => countPendingGates(s.messages))
  return mood === 'pending' ? t.pending(pending) : t[mood]
}

interface FaceProps {
  size?: number
  mood?: GitinMood
  /** Eyes follow the pointer and the field being typed in, and glance around when nothing moves. */
  gaze?: boolean
  /** Shares Gitin's life: wakes up glad, cheers commits and pushes. Off for the avatars in the history. */
  live?: boolean
  /** Happy eyes, e.g. while the orb is pulled far enough to open the chat. */
  happy?: boolean
  /** Look and colour to show instead of the ones in the settings (their previews). */
  look?: GitinLook
  material?: GitinMaterial
  /** Override whether Bloub renders as static SVG poster (defaults to `look !== undefined`). */
  staticPreview?: boolean
  /** Which side the incoming Gitin enters from during a shift handover (defaults to 'left'). */
  handoverSide?: 'left' | 'right'
  /** Optional local handover animation override (used by Settings preview without affecting the global orb). */
  handoverOverride?: GitinHandoverState | null
  /** Internal: drives a specific expression/quirk during shift handover choreography. */
  forcedQuirk?: { id: number; name: Quirk } | null
  /** Internal: fixes classic eye gaze direction during shift handover choreography. */
  gazeOffset?: { x: number; y: number }
  theme?: 'dark' | 'light'
  color?: string | null
}

const HANDOVER_EXPRESSIONS: Record<
  HandoverStyle,
  {
    out: Record<'greeting' | 'bump' | 'farewell', Quirk>
    in: Record<'greeting' | 'bump' | 'farewell', Quirk>
    baton: string
  }
> = {
  highfive: {
    out: { greeting: 'curious', bump: 'giggle', farewell: 'wink' },
    in: { greeting: 'hop', bump: 'pleased', farewell: 'hop' },
    baton: '✦'
  },
  leapfrog: {
    out: { greeting: 'stretch', bump: 'surprise', farewell: 'giggle' },
    in: { greeting: 'hop', bump: 'hop', farewell: 'proud' },
    baton: '★'
  },
  orbit: {
    out: { greeting: 'curious', bump: 'love', farewell: 'wink' },
    in: { greeting: 'curious', bump: 'love', farewell: 'pleased' },
    baton: '♥'
  },
  bow: {
    out: { greeting: 'nod', bump: 'pleased', farewell: 'wink' },
    in: { greeting: 'nod', bump: 'nod', farewell: 'pleased' },
    baton: '♪'
  }
}

/** Interactive dual-character handover stage with varied choreographies. */
function GitinHandover({
  handover,
  size,
  side,
  theme,
  color
}: {
  handover: GitinHandoverState
  size: number
  side: 'left' | 'right'
  theme?: 'dark' | 'light'
  color?: string | null
}): JSX.Element {
  const [phase, setPhase] = useState<'greeting' | 'bump' | 'farewell'>('greeting')
  const dir = side === 'right' ? 1 : -1

  useEffect(() => {
    const toBump = window.setTimeout(() => setPhase('bump'), 820)
    const toFarewell = window.setTimeout(() => setPhase('farewell'), 1320)
    return () => {
      window.clearTimeout(toBump)
      window.clearTimeout(toFarewell)
    }
  }, [])

  const choreography = HANDOVER_EXPRESSIONS[handover.style]
  const phaseStep = phase === 'greeting' ? 1 : phase === 'bump' ? 2 : 3
  const outQuirk: { id: number; name: Quirk } = { id: handover.id * 10 + phaseStep, name: choreography.out[phase] }
  const inQuirk: { id: number; name: Quirk } = { id: handover.id * 10 + phaseStep + 3, name: choreography.in[phase] }

  const outGaze =
    phase === 'greeting'
      ? { x: dir * 3.2, y: handover.style === 'leapfrog' ? -2.2 : -0.6 }
      : { x: 0, y: 0 }
  const inGaze = phase === 'greeting' ? { x: -dir * 3.2, y: -0.4 } : { x: 0, y: 0 }

  return (
    <span
      key={handover.id}
      className="gitin-handover"
      data-style={handover.style}
      style={
        {
          zoom: size / BASE_SIZE,
          '--dir': dir,
          '--handover-ms': `${HANDOVER_MS}ms`,
          ...(color ? { '--gitin-color': color } : {})
        } as CSSProperties
      }
      aria-hidden
    >
      <span className="gitin-handover-out">
        <GitinFace
          size={BASE_SIZE}
          look={handover.from.look}
          material={handover.from.material}
          staticPreview={false}
          happy={phase !== 'greeting'}
          forcedQuirk={outQuirk}
          gazeOffset={outGaze}
          theme={theme}
          color={color}
        />
      </span>
      <span className="gitin-handover-in">
        <GitinFace
          size={BASE_SIZE}
          look={handover.to.look}
          material={handover.to.material}
          staticPreview={false}
          happy={phase !== 'greeting'}
          forcedQuirk={inQuirk}
          gazeOffset={inGaze}
          theme={theme}
          color={color}
        />
      </span>
      <span className="gitin-handover-fx">
        <span className="gitin-handover-ring" />
        <span className="gitin-handover-baton">{choreography.baton}</span>
        <span className="gitin-handover-sparks">
          {HANDOVER_SPARKS.map((spark, i) => (
            <span
              key={i}
              style={
                {
                  '--dx': `${spark.dx}px`,
                  '--dy': `${spark.dy}px`,
                  '--c': spark.color,
                  animationDelay: `${spark.delay}ms`
                } as CSSProperties
              }
            />
          ))}
        </span>
      </span>
    </span>
  )
}

/** Gitin's face. Styles in global.css (.gitin). */
export function GitinFace({
  size = BASE_SIZE,
  mood = 'idle',
  gaze = false,
  live = false,
  happy = false,
  look,
  material,
  staticPreview,
  handoverSide = 'left',
  handoverOverride = null,
  forcedQuirk = null,
  gazeOffset,
  color,
  theme
}: FaceProps): JSX.Element {
  const ref = useRef<HTMLSpanElement>(null)
  const settings = useAppSettingsStore((s) => s.settings)
  const activeLook = useGitin((s) => s.activeLook)
  const activeMaterial = useGitin((s) => s.activeMaterial)
  const globalHandover = useGitin((s) => (live && look === undefined ? s.handover : null))
  const handover = handoverOverride ?? globalHandover
  const fallbackAppearance = resolveActiveGitinAppearance(settings)
  const resolvedLook = look ?? activeLook ?? fallbackAppearance.look
  const resolvedMaterial = material ?? (look === undefined ? activeMaterial ?? fallbackAppearance.material : undefined)
  const savedColor = settings?.gitinColor ?? null
  const body = settings?.gitinBodyColor ?? null
  const tone = color === undefined ? savedColor : color
  const shape = bloubShape(resolvedLook)
  const currentBloubTheme = useBloubTheme()
  const bloubBody = shape ? bloubPalette(shape, theme ?? currentBloubTheme, body).base : null
  const isBloubRef = useRef(Boolean(shape))
  const quirkSeq = useRef(0)
  const [bloubQuirk, setBloubQuirk] = useState<{ id: number; name: Quirk } | null>(null)
  const waking = useGitin((s) => live && s.waking)
  const cheering = useGitin((s) => live && s.cheering)
  // Read by the gesture timers, which outlive renders.
  const moodRef = useRef(mood)
  useEffect(() => {
    moodRef.current = mood
    isBloubRef.current = Boolean(shape)
  }, [mood, shape])

  // Gestures and reactions. They queue: each one plays to its end and the face
  // rests a moment before the next, so nothing is ever cut off mid-way.
  useEffect(() => {
    const face = ref.current
    if (!live || !face || prefersReducedMotion()) return
    let busy = false
    let queued: Quirk | null = null
    let last: Quirk | null = null
    let quirkTimer = 0
    let nextTimer = 0
    let pauseTimer = 0
    // You stopped typing: it looks at you and plays until you write again or it dozes off.
    let waiting = false

    function start(quirk: Quirk): void {
      if (!face) return
      busy = true
      last = quirk
      // The CSS reads how long the gesture lasts from here: one source for its timing.
      face.style.setProperty('--quirk-ms', `${QUIRKS[quirk]}ms`)
      face.dataset.quirk = quirk
      if (isBloubRef.current) setBloubQuirk({ id: ++quirkSeq.current, name: quirk })
      quirkTimer = window.setTimeout(() => {
        delete face.dataset.quirk
        quirkTimer = window.setTimeout(() => {
          busy = false
          const next = queued
          queued = null
          if (next) start(next)
        }, QUIRK_REST)
      }, QUIRKS[quirk])
    }
    /** Plays now, or right after the gesture under way; a newer request replaces an older queued one. */
    function request(quirk: Quirk): void {
      if (busy) queued = quirk
      else start(quirk)
    }
    function spontaneous(): void {
      if (moodRef.current === 'sleeping') waiting = false
      // While you type it just follows along.
      if (face?.dataset.listening !== undefined) return
      const options = (IDLE_QUIRKS[moodRef.current] ?? []).filter((q) => q !== last)
      if (!busy && !queued && options.length && document.visibilityState === 'visible')
        request(options[Math.floor(Math.random() * options.length)])
    }
    function scheduleNext(): void {
      window.clearTimeout(nextTimer)
      const [min, max] = waiting ? QUIRK_EVERY_WAITING : QUIRK_EVERY
      nextTimer = window.setTimeout(
        () => {
          spontaneous()
          scheduleNext()
        },
        (min + Math.random() * (max - min)) * 1000
      )
    }
    scheduleNext()

    function onKeyDown(e: KeyboardEvent): void {
      if (!face || !(e.target as HTMLElement | null)?.matches?.('textarea, input')) return
      // Typing to it: leans in and follows along (the gaze effect tracks the caret).
      waiting = false
      face.dataset.listening = ''
      window.clearTimeout(pauseTimer)
      pauseTimer = window.setTimeout(() => {
        delete face.dataset.listening
        // Looks at you, and starts playing.
        face.style.setProperty('--lx', '0')
        face.style.setProperty('--ly', '0')
        waiting = true
        spontaneous()
        scheduleNext()
      }, TYPING_PAUSE)
    }
    // Poked: a giggle.
    function onPoke(): void {
      if (moodRef.current === 'idle' || moodRef.current === 'thinking') request('giggle')
    }
    // What just happened in the chat: praise, a complaint, a change that worked
    // or failed or was turned down; otherwise a reply landing fine gets a glad nod.
    const unsubscribe = useAiStore.subscribe((s, prev) => {
      const reaction = s.messages !== prev.messages ? gitinReaction(prev.messages, s.messages) : null
      if (reaction) request(reaction)
      else if (prev.isBusy && !s.isBusy && !s.error && countPendingGates(s.messages) === 0) request('pleased')
    })
    window.addEventListener('keydown', onKeyDown, { passive: true })
    face.addEventListener('pointerdown', onPoke)
    return () => {
      window.clearTimeout(quirkTimer)
      window.clearTimeout(nextTimer)
      window.clearTimeout(pauseTimer)
      unsubscribe()
      window.removeEventListener('keydown', onKeyDown)
      face.removeEventListener('pointerdown', onPoke)
      delete face.dataset.quirk
      delete face.dataset.listening
    }
  }, [live])

  useEffect(() => {
    const face = ref.current
    // Bloub 的视线跟随由播放器处理，经典造型才需要全局指针监听。
    if (shape || !gaze || !face || prefersReducedMotion()) return
    let frame = 0
    let x = 0
    let y = 0
    let still = Date.now()
    let glanceBack = 0

    function lookAt(tx: number, ty: number): void {
      if (!face) return
      const r = face.getBoundingClientRect()
      // Each axis on its own, so a caret moving along a line far below still turns the eyes.
      const reach = (d: number): number => Math.max(-1, Math.min(1, d / LOOK_REACH))
      face.style.setProperty('--lx', (reach(tx - (r.left + r.width / 2)) * LOOK_X).toFixed(2))
      face.style.setProperty('--ly', (reach(ty - (r.top + r.height / 2)) * LOOK_Y).toFixed(2))
    }
    function onPointerMove(e: PointerEvent): void {
      still = Date.now()
      x = e.clientX
      y = e.clientY
      if (!frame)
        frame = requestAnimationFrame(() => {
          frame = 0
          lookAt(x, y)
        })
    }
    function onKeyDown(e: KeyboardEvent): void {
      still = Date.now()
      const field = e.target as HTMLElement | null
      if (!(field instanceof HTMLTextAreaElement || field instanceof HTMLInputElement)) return
      // After the key has landed in the field: follows the caret as you write.
      requestAnimationFrame(() => {
        const caret = caretPoint(field)
        lookAt(caret.x, caret.y)
      })
    }
    // Nothing to follow: a curious glance somewhere now and then, then back.
    const glance = window.setInterval(() => {
      if (!face || Date.now() - still < 5000 || Math.random() > 0.35) return
      face.style.setProperty('--lx', ((Math.random() * 2 - 1) * LOOK_X).toFixed(2))
      face.style.setProperty('--ly', ((Math.random() * 2 - 1) * LOOK_Y).toFixed(2))
      window.clearTimeout(glanceBack)
      glanceBack = window.setTimeout(() => {
        face.style.setProperty('--lx', '0')
        face.style.setProperty('--ly', '0')
      }, 1100)
    }, 2500)
    window.addEventListener('pointermove', onPointerMove, { passive: true })
    window.addEventListener('keydown', onKeyDown, { passive: true })
    return () => {
      window.clearInterval(glance)
      window.clearTimeout(glanceBack)
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [gaze, shape])

  if (handover) {
    return <GitinHandover key={handover.id} handover={handover} size={size} side={handoverSide} theme={theme} color={tone} />
  }

  const isPreview = staticPreview ?? look !== undefined
  const activeBloubQuirk = forcedQuirk ?? bloubQuirk

  return (
    <span
      ref={ref}
      className="gitin"
      data-look={resolvedLook}
      data-bloub={shape?.id}
      data-body={body ? '' : undefined}
      data-mood={mood}
      data-quirk={forcedQuirk?.name}
      data-waking={waking || undefined}
      data-happy={happy || undefined}
      data-cheering={cheering || undefined}
      style={
        {
          zoom: size / BASE_SIZE,
          // About one screen pixel of soft edge, at any size (.gitin::before).
          '--feather': `${(1.1 * BASE_SIZE) / size}px`,
          ...(forcedQuirk && { '--quirk-ms': `${QUIRKS[forcedQuirk.name]}ms` }),
          ...(gazeOffset && { '--lx': String(gazeOffset.x), '--ly': String(gazeOffset.y) }),
          ...(tone && { '--gitin-color': tone }),
          ...(body && { '--gitin-body': body }),
          ...(bloubBody && { '--bloub-body': bloubBody })
        } as CSSProperties
      }
      aria-hidden
    >
      <span className="gitin-aura" />
      {shape ? (
        <BloubFace
          shape={shape}
          mood={mood}
          happy={happy || cheering || waking}
          size={size}
          baseSize={BASE_SIZE}
          gaze={gaze}
          live={live}
          quirk={activeBloubQuirk}
          preview={isPreview}
          theme={theme}
          body={body}
          tone={tone}
          material={resolvedMaterial}
        />
      ) : (
        <>
          <span className="gitin-shine" />
          <span className="gitin-eyes">
            <span className="gitin-eye" />
            <span className="gitin-eye" />
          </span>
        </>
      )}
      {/* Floating around it in some gestures: a hummed tune, a surprise, a sweat drop, pride, praise. Gitin itself has only its eyes. */}
      <span className="gitin-note">♪</span>
      <span className="gitin-alert">!</span>
      {cheering && (
        <span className="gitin-confetti">
          {CONFETTI.map((piece, i) => (
            <span
              key={i}
              style={
                {
                  '--dx': `${piece.dx}px`,
                  '--dy': `${piece.dy}px`,
                  '--c': piece.color,
                  animationDelay: `${piece.delay}ms`
                } as CSSProperties
              }
            />
          ))}
        </span>
      )}
      <span className="gitin-sweat" />
      <span className="gitin-sparkles">
        <span>✦</span>
        <span>✦</span>
        <span>✦</span>
      </span>
      <span className="gitin-hearts">
        <span>♥</span>
        <span>♥</span>
      </span>
      {mood === 'sleeping' && (
        <span className="gitin-zzz">
          <span>z</span>
          <span>z</span>
          <span>z</span>
        </span>
      )}
      {mood === 'idea' && (
        <svg className="gitin-spark" viewBox="0 0 24 24">
          <path d="M12 1.5 13.9 10.1 22.5 12 13.9 13.9 12 22.5 10.1 13.9 1.5 12 10.1 10.1Z" />
        </svg>
      )}
    </span>
  )
}
