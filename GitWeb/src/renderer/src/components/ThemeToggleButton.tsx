import { useId } from 'react'
import { m } from 'motion/react'
import { useAppSettingsStore } from '../store/appSettingsStore'
import { resolveTheme, switchThemeWithTransition } from '../lib/theme'
import { useT } from '../lib/i18n'

/**
 * Morphing Sun/Moon theme toggle matching Lucide's 1.65px stroke geometry.
 */
export default function ThemeToggleButton({
  className,
  size = 16
}: {
  className: string
  size?: number
}): JSX.Element {
  const maskId = useId()
  const colorScheme = useAppSettingsStore((s) => s.settings?.colorScheme ?? 'system')
  const darkSurface = useAppSettingsStore((s) => s.settings?.darkSurface ?? 'graphite')
  const updateSettings = useAppSettingsStore((s) => s.updateSettings)
  const title = useT().topBar.toggleThemeTitle
  const isDark = resolveTheme(colorScheme).startsWith('dark')

  return (
    <button
      type="button"
      data-theme-trigger="true"
      onClick={(e) => {
        const next = isDark ? 'light' : 'dark'
        switchThemeWithTransition(next, e.currentTarget, () => void updateSettings({ colorScheme: next }), darkSurface)
      }}
      title={title}
      aria-label={title}
      aria-pressed={isDark}
      className={className}
    >
      <m.svg
        width={size}
        height={size}
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        animate={{ rotate: isDark ? 36 : 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 24 }}
        aria-hidden
      >
        <mask id={maskId}>
          <rect x="0" y="0" width="24" height="24" fill="white" />
          <m.circle
            initial={false}
            animate={{ cx: isDark ? 16 : 26, cy: isDark ? 8 : 0, r: isDark ? 6.5 : 4 }}
            transition={{ type: 'spring', stiffness: 340, damping: 26 }}
            fill="black"
          />
        </mask>
        <m.circle
          cx="12"
          cy="12"
          initial={false}
          animate={{ r: isDark ? 7.5 : 4.5 }}
          transition={{ type: 'spring', stiffness: 340, damping: 26 }}
          fill="currentColor"
          mask={`url(#${maskId})`}
        />
        <m.g
          initial={false}
          animate={{ opacity: isDark ? 0 : 1, scale: isDark ? 0.5 : 1 }}
          transition={{ duration: 0.18, ease: [0.22, 0.8, 0.2, 1] }}
          style={{ transformOrigin: '12px 12px' }}
        >
          <line x1="12" y1="2.2" x2="12" y2="4.2" />
          <line x1="12" y1="19.8" x2="12" y2="21.8" />
          <line x1="4.93" y1="4.93" x2="6.34" y2="6.34" />
          <line x1="17.66" y1="17.66" x2="19.07" y2="19.07" />
          <line x1="2.2" y1="12" x2="4.2" y2="12" />
          <line x1="19.8" y1="12" x2="21.8" y2="12" />
          <line x1="6.34" y1="17.66" x2="4.93" y2="19.07" />
          <line x1="19.07" y1="4.93" x2="17.66" y2="6.34" />
        </m.g>
      </m.svg>
    </button>
  )
}
