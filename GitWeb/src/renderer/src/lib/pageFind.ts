import { buildLiteralSearchRegex } from './wordDiff'

const MAX_PAGE_MATCHES = 2000
const SKIP_SELECTOR = '[data-find-bar], [aria-hidden="true"], [inert], script, style, noscript, svg'

const HIGHLIGHT_ALL = 'app-find'
const HIGHLIGHT_ACTIVE = 'app-find-active'

type HighlightRegistryLike = {
  set(name: string, highlight: unknown): void
  delete(name: string): boolean
}

function getHighlightRegistry(): HighlightRegistryLike | null {
  if (typeof CSS === 'undefined' || !('highlights' in CSS)) return null
  return (CSS as unknown as { highlights?: HighlightRegistryLike }).highlights ?? null
}

function isVisibleElement(el: Element | null): boolean {
  if (!el) return false
  if (el.closest(SKIP_SELECTOR)) return false
  return el.getClientRects().length > 0
}

/**
 * Collects live DOM Ranges matching `query` inside `root` without mutating any DOM nodes,
 * so React reconciliation is never disturbed.
 */
export function collectPageMatches(root: Node, query: string, caseSensitive: boolean): Range[] {
  if (!query || typeof document === 'undefined') return []
  const doc = root.ownerDocument ?? document
  const pattern = buildLiteralSearchRegex(query, caseSensitive)
  const ranges: Range[] = []
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT)

  let node: Node | null
  while ((node = walker.nextNode())) {
    const text = node.nodeValue
    if (!text || !text.trim()) continue
    if (!isVisibleElement(node.parentElement)) continue
    pattern.lastIndex = 0
    let match: RegExpExecArray | null
    while ((match = pattern.exec(text))) {
      if (match[0].length === 0) break
      const range = doc.createRange()
      range.setStart(node, match.index)
      range.setEnd(node, pattern.lastIndex)
      if (range.getClientRects().length > 0) {
        ranges.push(range)
        if (ranges.length >= MAX_PAGE_MATCHES) return ranges
      }
    }
  }
  return ranges
}

export function clearPageHighlights(): void {
  const registry = getHighlightRegistry()
  if (!registry) return
  registry.delete(HIGHLIGHT_ALL)
  registry.delete(HIGHLIGHT_ACTIVE)
}

export function applyPageHighlights(ranges: Range[], activeIndex: number | null, scrollToActive = true): void {
  const registry = getHighlightRegistry()
  if (!ranges.length) {
    clearPageHighlights()
    return
  }

  const active = activeIndex === null ? undefined : ranges[Math.max(0, Math.min(activeIndex, ranges.length - 1))]
  if (registry && typeof Highlight !== 'undefined') {
    registry.set(HIGHLIGHT_ALL, new Highlight(...ranges))
    if (active) registry.set(HIGHLIGHT_ACTIVE, new Highlight(active))
    else registry.delete(HIGHLIGHT_ACTIVE)
  }

  if (scrollToActive && active && active.startContainer.isConnected) {
    const target = active.startContainer.parentElement
    if (target) target.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' })
  }
}
