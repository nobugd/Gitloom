import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useT } from '../lib/i18n'
import { isOverlayActive } from '../lib/useFocusTrap'
import { applyPageHighlights, clearPageHighlights, collectPageMatches } from '../lib/pageFind'
import FloatingFindBar from './FloatingFindBar'

function selectedSeedText(): string | null {
  const raw = window.getSelection()?.toString()
  if (!raw) return null
  const trimmed = raw.trim()
  if (!trimmed || trimmed.length > 80 || /[\r\n]/.test(trimmed)) return null
  return trimmed
}

/**
 * App-level Ctrl+F / F3 handler and floating find pill.
 * Always prevents Edge WebView2's oversized native find box from popping over
 * the frameless titlebar, while deferring to DiffViewer when a diff handles Ctrl+F first.
 */
export default function PageFindHost(): JSX.Element | null {
  const t = useT().ui
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [caseSensitive, setCaseSensitive] = useState(false)
  const [matchCount, setMatchCount] = useState(0)
  const [activeIndex, setActiveIndex] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const rangesRef = useRef<Range[]>([])
  const previousFocusRef = useRef<HTMLElement | null>(null)

  const close = useCallback(() => {
    setOpen(false)
    rangesRef.current = []
    setMatchCount(0)
    setActiveIndex(0)
    clearPageHighlights()
    const prev = previousFocusRef.current
    previousFocusRef.current = null
    if (prev && prev.isConnected) prev.focus({ preventScroll: true })
  }, [])

  const runSearch = useCallback((nextQuery: string, nextCase: boolean, scroll = true) => {
    const root = document.getElementById('root') ?? document.body
    const ranges = collectPageMatches(root, nextQuery, nextCase)
    rangesRef.current = ranges
    setMatchCount(ranges.length)
    setActiveIndex(0)
    applyPageHighlights(ranges, 0, scroll)
  }, [])

  const jump = useCallback(
    (step: number) => {
      if (!query) return
      let ranges = rangesRef.current
      // Re-scan if React re-rendered and detached previously collected nodes.
      if (!ranges.length || ranges.some((r) => !r.startContainer.isConnected)) {
        const root = document.getElementById('root') ?? document.body
        ranges = collectPageMatches(root, query, caseSensitive)
        rangesRef.current = ranges
        setMatchCount(ranges.length)
      }
      if (!ranges.length) {
        clearPageHighlights()
        setActiveIndex(0)
        return
      }
      setActiveIndex((prev) => {
        const next = (prev + step + ranges.length) % ranges.length
        applyPageHighlights(ranges, next, true)
        return next
      })
    },
    [query, caseSensitive]
  )

  useEffect(() => {
    if (!open) {
      clearPageHighlights()
      return
    }
    const timer = window.setTimeout(() => runSearch(query, caseSensitive, true), query ? 40 : 0)
    return () => window.clearTimeout(timer)
  }, [open, query, caseSensitive, runSearch])

  useEffect(() => {
    if (!open) return
    const raf = requestAnimationFrame(() => {
      inputRef.current?.focus()
      inputRef.current?.select()
    })
    return () => cancelAnimationFrame(raf)
  }, [open])

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent): void {
      if (e.isComposing) return
      const isCtrlF = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'f'
      const isF3 = !e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'F3'

      if (isCtrlF) {
        // DiffViewer intercepts in capture phase and marks defaultPrevented when active.
        if (e.defaultPrevented) {
          if (open) close()
          return
        }
        e.preventDefault()
        if (isOverlayActive()) return
        if (!open) {
          const activeEl = document.activeElement
          previousFocusRef.current = activeEl instanceof HTMLElement ? activeEl : null
          const seed = selectedSeedText()
          if (seed) setQuery(seed)
          setOpen(true)
        } else {
          inputRef.current?.focus()
          inputRef.current?.select()
        }
        return
      }

      if (isF3 && open && !e.defaultPrevented) {
        e.preventDefault()
        jump(e.shiftKey ? -1 : 1)
        return
      }

      if (e.key === 'Escape' && open && !e.defaultPrevented) {
        e.preventDefault()
        close()
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, close, jump])

  useEffect(() => () => clearPageHighlights(), [])

  if (typeof document === 'undefined') return null
  return createPortal(
    <FloatingFindBar
      open={open}
      query={query}
      onQueryChange={setQuery}
      caseSensitive={caseSensitive}
      onToggleCaseSensitive={() => setCaseSensitive((v) => !v)}
      activeIndex={activeIndex}
      matchCount={matchCount}
      placeholder={t.findInPage}
      onPrev={() => jump(-1)}
      onNext={() => jump(1)}
      onClose={close}
      inputRef={inputRef}
      className="fixed top-[44px] right-3.5 z-[65]"
    />,
    document.body
  )
}
