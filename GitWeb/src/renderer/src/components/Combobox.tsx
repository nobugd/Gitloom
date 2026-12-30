import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, m } from 'motion/react'
import { Check, ChevronDown } from 'lucide-react'
import { useClickOutside } from '../lib/useClickOutside'
import { prefersReducedMotion } from '../lib/disintegrate'
import { opensUpward } from '../lib/dropdownPlacement'
import { useT } from '../lib/i18n'

export interface ComboboxOption {
  value: string
  label: string
}

interface ComboboxProps {
  value: string
  onChange: (value: string) => void
  options: ComboboxOption[]
  placeholder?: string
  /** Accessible name when the trigger's visible text is only the current value. */
  ariaLabel?: string
  /** Id of a hint that describes the field (kept on both the trigger and the search input). */
  ariaDescribedBy?: string
  /** Whether opening turns the trigger into a filter input. Set false for compact fixed-option selects. */
  searchable?: boolean
  disabled?: boolean
  className?: string
  triggerClassName?: string
}

// max-h-64 and the height of one option row, for deciding where the list fits.
const LIST_MAX_HEIGHT = 256
const OPTION_HEIGHT = 34
const VIEWPORT_MARGIN = 8

interface MenuCoords {
  left: number
  top?: number
  bottom?: number
  minWidth: number
  maxWidth: number
  upward: boolean
}

function measureMenu(anchor: HTMLElement, optionCount: number): MenuCoords {
  const rect = anchor.getBoundingClientRect()
  const listHeight = Math.min(LIST_MAX_HEIGHT, Math.max(1, optionCount) * OPTION_HEIGHT + 10)
  const above = rect.top - VIEWPORT_MARGIN
  const below = window.innerHeight - rect.bottom - VIEWPORT_MARGIN
  const upward = opensUpward(above, below, listHeight)
  const maxWidth = Math.max(160, window.innerWidth - VIEWPORT_MARGIN * 2)
  const minWidth = Math.min(rect.width, maxWidth)
  const left = Math.max(VIEWPORT_MARGIN, Math.min(rect.left, window.innerWidth - minWidth - VIEWPORT_MARGIN))
  return upward
    ? { left, bottom: window.innerHeight - rect.top + 4, minWidth, maxWidth, upward }
    : { left, top: rect.bottom + 4, minWidth, maxWidth, upward }
}

function Combobox({
  value,
  onChange,
  options,
  placeholder,
  ariaLabel,
  ariaDescribedBy,
  searchable = true,
  disabled,
  className,
  triggerClassName
}: ComboboxProps): JSX.Element {
  const listboxId = useId()
  const optionIdPrefix = useId()
  const [open, setOpen] = useState(false)
  const [coords, setCoords] = useState<MenuCoords | null>(null)
  const [search, setSearch] = useState('')
  const t = useT().ui
  const [highlighted, setHighlighted] = useState(0)
  const ref = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const outsideRefs = useMemo(() => [ref, listRef], [])
  const close = useCallback(() => setOpen(false), [])
  useClickOutside(outsideRefs, close)

  const selected = options.find((o) => o.value === value)

  const filtered = useMemo(
    () =>
      searchable && search.trim()
        ? options.filter((o) => o.label.toLowerCase().includes(search.trim().toLowerCase()))
        : options,
    [options, search, searchable]
  )

  const activeDescendantId =
    open && filtered[highlighted] ? `${optionIdPrefix}-${filtered[highlighted].value}` : undefined
  const accessibleName = ariaLabel ?? placeholder
  const reduced = prefersReducedMotion()

  function openDropdown(): void {
    if (disabled) return
    setSearch('')
    const selectedIndex = options.findIndex((o) => o.value === value)
    setHighlighted(Math.max(0, selectedIndex))
    if (ref.current) setCoords(measureMenu(ref.current, options.length))
    setOpen(true)
  }

  function choose(optionValue: string): void {
    onChange(optionValue)
    setOpen(false)
    setSearch('')
    triggerRef.current?.focus()
  }

  useEffect(() => {
    if (open && searchable) inputRef.current?.focus()
  }, [open, searchable])

  useLayoutEffect(() => {
    if (!open || !ref.current) return
    const anchor = ref.current
    const sync = (): void => setCoords(measureMenu(anchor, filtered.length))
    sync()
    function onScroll(event: Event): void {
      if (listRef.current && event.target instanceof Node && listRef.current.contains(event.target)) return
      sync()
    }
    window.addEventListener('resize', sync)
    window.addEventListener('scroll', onScroll, true)
    return () => {
      window.removeEventListener('resize', sync)
      window.removeEventListener('scroll', onScroll, true)
    }
  }, [open, filtered.length])

  // A new search starts the highlight over at the top, decided during render.
  const [searchShown, setSearchShown] = useState(search)
  if (searchShown !== search) {
    setSearchShown(search)
    setHighlighted(0)
  }

  function handleKeyDown(e: React.KeyboardEvent): void {
    if (!open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        openDropdown()
      }
      return
    }
    if (e.key === 'Escape') {
      e.preventDefault()
      e.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
      return
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setHighlighted((h) => Math.min(h + 1, Math.max(0, filtered.length - 1)))
      return
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setHighlighted((h) => Math.max(h - 1, 0))
      return
    }
    if (e.key === 'Home') {
      e.preventDefault()
      setHighlighted(0)
      return
    }
    if (e.key === 'End') {
      e.preventDefault()
      setHighlighted(Math.max(0, filtered.length - 1))
      return
    }
    if (e.key === 'Enter' || (!searchable && e.key === ' ')) {
      e.preventDefault()
      const option = filtered[highlighted]
      if (option) choose(option.value)
    }
  }

  const triggerSizing = triggerClassName ?? 'h-[34px] text-body'

  return (
    <div className={`relative ${className ?? ''}`} ref={ref}>
      {open && searchable ? (
        <div className={`field flex w-full items-center gap-2 py-0 ${triggerSizing}`}>
          <input
            ref={inputRef}
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={selected?.label ?? placeholder ?? t.searchPlaceholder}
            aria-label={accessibleName ?? t.searchOption}
            aria-describedby={ariaDescribedBy}
            role="combobox"
            aria-expanded="true"
            aria-controls={listboxId}
            aria-activedescendant={activeDescendantId}
            aria-autocomplete="list"
            className="w-full bg-transparent text-inherit text-primary-text placeholder:text-tertiary-text outline-none"
          />
          <ChevronDown size={14} className="shrink-0 rotate-180 text-tertiary-text transition-transform duration-150" aria-hidden />
        </div>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          role={searchable ? undefined : 'combobox'}
          disabled={disabled}
          onClick={() => (open ? setOpen(false) : openDropdown())}
          onKeyDown={handleKeyDown}
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={listboxId}
          aria-activedescendant={searchable ? undefined : activeDescendantId}
          aria-label={accessibleName}
          aria-describedby={ariaDescribedBy}
          className={`field flex w-full items-center justify-between gap-2 py-0 text-left disabled:opacity-40 ${triggerSizing}`}
        >
          <span className={`truncate ${selected ? 'text-primary-text' : 'text-tertiary-text'}`}>
            {selected?.label ?? placeholder ?? t.selectPlaceholder}
          </span>
          <ChevronDown
            size={14}
            className={`shrink-0 text-tertiary-text transition-transform duration-150 ${open ? 'rotate-180 text-primary-text' : ''}`}
            aria-hidden
          />
        </button>
      )}

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {open && coords && (
              <m.ul
                ref={listRef}
                id={listboxId}
                role="listbox"
                initial={reduced ? { opacity: 0 } : { opacity: 0, y: coords.upward ? 4 : -4, scale: 0.985 }}
                animate={reduced ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
                exit={reduced ? { opacity: 0 } : { opacity: 0, y: coords.upward ? 3 : -3, scale: 0.985 }}
                transition={{ duration: 0.12, ease: 'easeOut' }}
                style={{
                  left: coords.left,
                  top: coords.top,
                  bottom: coords.bottom,
                  minWidth: coords.minWidth,
                  maxWidth: coords.maxWidth
                }}
                className="fixed z-[90] max-h-64 overflow-y-auto rounded-md border border-default-border bg-obsidian-panel p-1 shadow-floating"
              >
                {filtered.length === 0 && (
                  <li className="px-3 py-2 text-caption text-tertiary-text" role="presentation">
                    {t.noResults}
                  </li>
                )}
                {filtered.map((option, index) => {
                  const isSelected = option.value === value
                  const isHighlighted = index === highlighted
                  return (
                    <li
                      key={option.value}
                      id={`${optionIdPrefix}-${option.value}`}
                      role="option"
                      aria-selected={isSelected}
                    >
                      <button
                        type="button"
                        tabIndex={-1}
                        onMouseDown={(e) => e.preventDefault()}
                        onMouseEnter={() => setHighlighted(index)}
                        onClick={() => choose(option.value)}
                        className={`flex w-full items-center justify-between gap-2.5 rounded-sm px-2.5 py-1.5 text-left text-body transition-colors duration-75 ${
                          isHighlighted
                            ? 'bg-hover-overlay text-primary-text'
                            : isSelected
                              ? 'text-command-blue'
                              : 'text-primary-text'
                        }`}
                      >
                        <span className={`truncate ${isSelected ? 'font-medium text-command-blue' : ''}`}>
                          {option.label}
                        </span>
                        {isSelected && <Check size={14} className="shrink-0 text-command-blue" aria-hidden />}
                      </button>
                    </li>
                  )
                })}
              </m.ul>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  )
}

export default Combobox
