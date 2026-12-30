import { useRef } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { useT } from '../lib/i18n'
import { useFocusTrap } from '../lib/useFocusTrap'

export default function ShortcutsDialog({ close }: { close: () => void }): JSX.Element {
  const panel = useRef<HTMLDivElement>(null)
  useFocusTrap(panel, true, { onEscape: close })
  const { topBar, common, changes, initial } = useT()
  const t = topBar.shortcuts
  const mod = /Mac/i.test(navigator.platform) ? '⌘' : 'Ctrl'
  const groups = [
    [t.navigation, [[mod + ' + K', topBar.commandPalette.trigger], [mod + ' + 1–9', initial.tabNumber], ['Ctrl + Tab / Ctrl + Shift + Tab', initial.cycleTabs], ['↑ / ↓', changes.shortcutNavigate]]],
    [t.changes, [
      [mod + ' + Enter', t.commit],
      [mod + ' + Shift + S', changes.shortcutStageAll],
      [mod + ' + Shift + U', t.unstage],
      [changes.keySpace, t.toggle]
    ]],
    [t.review, [[mod + ' + F', t.search]]],
    [t.overlays, [['Escape', t.dismiss], ['?', t.title]]]
  ] as const

  return createPortal(
    <div className="fixed inset-0 z-[80] grid place-items-center bg-modal-scrim/75 p-4">
      <div ref={panel} role="dialog" aria-modal="true" aria-label={t.title}
        className="max-h-[90vh] w-full max-w-md overflow-auto rounded-xl border border-default-border bg-midnight-base p-5 text-primary-text shadow-floating">
        <header className="flex items-center justify-between">
          <h2 className="text-title font-semibold">{t.title}</h2>
          <button type="button" className="rounded p-1 hover:bg-hover-overlay" aria-label={common.close} onClick={close}>
            <X size={16} aria-hidden />
          </button>
        </header>
        {groups.map(([title, rows]) => (
          <section key={title} className="mt-4 border-t border-default-border pt-3">
            <h3 className="mb-2 text-caption font-semibold text-secondary-text">{title}</h3>
            <dl className="space-y-2 text-caption">
              {rows.map(([keys, action]) => (
                <div key={keys} className="flex items-center justify-between gap-3">
                  <dt>{action}</dt>
                  <dd><kbd className="kbd whitespace-nowrap">{keys}</kbd></dd>
                </div>
              ))}
            </dl>
          </section>
        ))}
      </div>
    </div>,
    document.body
  )
}
