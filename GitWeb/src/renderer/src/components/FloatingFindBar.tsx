import type { RefObject } from 'react'
import { AnimatePresence, m } from 'motion/react'
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react'
import { prefersReducedMotion } from '../lib/disintegrate'
import { useT } from '../lib/i18n'

interface FloatingFindBarProps {
  open: boolean
  query: string
  onQueryChange: (value: string) => void
  caseSensitive: boolean
  onToggleCaseSensitive: () => void
  activeIndex: number
  matchCount: number
  placeholder: string
  onPrev: () => void
  onNext: () => void
  onClose: () => void
  inputRef: RefObject<HTMLInputElement | null>
  className?: string
}

/**
 * Shared floating frosted find capsule used by both DiffViewer and app-level Ctrl+F,
 * replacing the oversized browser/WebView2 find box with a compact IDE-grade bar.
 */
export default function FloatingFindBar({
  open,
  query,
  onQueryChange,
  caseSensitive,
  onToggleCaseSensitive,
  activeIndex,
  matchCount,
  placeholder,
  onPrev,
  onNext,
  onClose,
  inputRef,
  className = ''
}: FloatingFindBarProps): JSX.Element {
  const t = useT().ui
  const reduced = prefersReducedMotion()
  const hasQuery = query.length > 0
  const hasMatches = matchCount > 0
  const noMatches = hasQuery && !hasMatches

  return (
    <AnimatePresence>
      {open && (
        <m.div
          key="floating-find-bar"
          role="search"
          data-find-bar
          data-no-matches={noMatches || undefined}
          initial={reduced ? { opacity: 0 } : { opacity: 0, y: -8, scale: 0.965 }}
          animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={reduced ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.975 }}
          transition={
            reduced
              ? { duration: 0.1 }
              : { type: 'spring', stiffness: 560, damping: 36, mass: 0.65 }
          }
          className={`find-bar ${className}`}
        >
          <Search
            size={13}
            className={`shrink-0 transition-colors duration-150 ${
              noMatches ? 'text-danger-red' : hasMatches ? 'text-command-blue' : 'text-tertiary-text'
            }`}
            aria-hidden
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            placeholder={placeholder}
            aria-label={placeholder}
            spellCheck={false}
            autoComplete="off"
            className="find-bar-input"
            onChange={(e) => onQueryChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing) return
              if (e.key === 'Enter' || e.key === 'F3') {
                e.preventDefault()
                e.stopPropagation()
                if (e.shiftKey) onPrev()
                else onNext()
              } else if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                onClose()
              }
            }}
          />
          {hasQuery && (
            <button
              type="button"
              className="find-bar-clear"
              title={t.clearSearch}
              aria-label={t.clearSearch}
              onClick={() => {
                onQueryChange('')
                inputRef.current?.focus()
              }}
            >
              <X size={11} strokeWidth={2.2} aria-hidden />
            </button>
          )}
          {hasQuery && (
            <span aria-live="polite" className={`find-bar-count${noMatches ? ' is-empty' : ''}`}>
              {hasMatches ? `${activeIndex + 1} / ${matchCount}` : t.noMatches}
            </span>
          )}
          <button
            type="button"
            className="find-bar-toggle"
            aria-pressed={caseSensitive}
            title={t.matchCase}
            aria-label={t.matchCase}
            onClick={() => {
              onToggleCaseSensitive()
              inputRef.current?.focus()
            }}
          >
            Aa
          </button>
          <span className="find-bar-divider" aria-hidden />
          <button
            type="button"
            className="find-bar-btn"
            disabled={!hasMatches}
            title={`${t.prevMatch} (Shift+Enter)`}
            aria-label={t.prevMatch}
            onClick={onPrev}
          >
            <ChevronUp size={14} aria-hidden />
          </button>
          <button
            type="button"
            className="find-bar-btn"
            disabled={!hasMatches}
            title={`${t.nextMatch} (Enter)`}
            aria-label={t.nextMatch}
            onClick={onNext}
          >
            <ChevronDown size={14} aria-hidden />
          </button>
          <button
            type="button"
            className="find-bar-btn"
            title={`${t.closeSearch} (Esc)`}
            aria-label={t.closeSearch}
            onClick={onClose}
          >
            <X size={13} aria-hidden />
          </button>
        </m.div>
      )}
    </AnimatePresence>
  )
}
