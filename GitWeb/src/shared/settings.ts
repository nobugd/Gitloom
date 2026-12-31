import type { LanguagePreference } from './i18n/locales'
import type { SensitiveCheckMode } from './sensitiveFiles'
import type { IdentityProfile } from './identity'
import {
  CODE_MINIMAP_STYLES,
  DARK_SURFACES,
  DEFAULT_APP_SETTINGS,
  DEFAULT_COMMIT_MAX_LENGTH,
  GITIN_LOOKS,
  GITIN_MATERIALS,
  GITIN_RANDOM_HANDOVER_HOUR,
  GITIN_SHIFT_MODES,
  MAX_CLONE_BASE_FOLDERS,
  MAX_COMMIT_MAX_LENGTH,
  MAX_GITIN_RANDOM_DAYS,
  MAX_GITIN_SHIFTS,
  MAX_PROTECTED_BRANCHES,
  MIN_COMMIT_MAX_LENGTH,
  MIN_GITIN_RANDOM_DAYS
} from './generated/constants'

// Defined by the Rust backend (src-tauri/src/settings.rs), which applies them too.
export {
  CODE_MINIMAP_STYLES,
  DARK_SURFACES,
  DEFAULT_APP_SETTINGS,
  DEFAULT_COMMIT_MAX_LENGTH,
  GITIN_LOOKS,
  GITIN_MATERIALS,
  GITIN_RANDOM_HANDOVER_HOUR,
  GITIN_SHIFT_MODES,
  MAX_CLONE_BASE_FOLDERS,
  MAX_COMMIT_MAX_LENGTH,
  MAX_GITIN_RANDOM_DAYS,
  MAX_GITIN_SHIFTS,
  MAX_PROTECTED_BRANCHES,
  MIN_COMMIT_MAX_LENGTH,
  MIN_GITIN_RANDOM_DAYS
}

/** Manual color-scheme override. `system` follows OS prefers-color-scheme;
 *  high-contrast variants are derived from prefers-contrast at apply time. */
export type ColorSchemePreference = 'system' | 'dark' | 'light'
export type DarkSurface = (typeof DARK_SURFACES)[number]
/** 源码右侧导航图的显示方式：宽缩略图或边缘色条。 */
export type CodeMinimapStyle = (typeof CODE_MINIMAP_STYLES)[number]

/** Gitin 的经典造型及 Bloub 形象，取值与后端校验共用同一份清单。 */
export type GitinLook = (typeof GITIN_LOOKS)[number]
export type GitinMaterialId = (typeof GITIN_MATERIALS)[number]
export type GitinShiftMode = (typeof GITIN_SHIFT_MODES)[number]

export interface GitinShiftSlot {
  id: string
  /** 24-hour local start time in `HH:MM` format. */
  startTime: string
  look: GitinLook
  material: GitinMaterialId
}

/** A colour as `#rrggbb`, or null when it is not one. */
export function sanitizeHexColor(value: unknown): string | null {
  return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : null
}

export interface AppSettings {
  lastRepositoryPath: string | null
  // When true, a successful commit is immediately followed by a push (and
  // publishes the branch first if it has no upstream yet) — skips the
  // separate "now push it" step for people who always do both anyway.
  commitAndPush: boolean
  // Empty keeps the original message and follows the interface language, respectively.
  commitTemplate: string
  commitLanguage: string
  // Maximum characters for an AI-generated commit message (summary + body).
  commitMaxLength: number
  // When true, commits made through the app carry a Co-authored-by trailer
  // crediting OpenGitDesktop — the way users can support the project.
  coAuthorProject: boolean
  // Before each commit (Changes view and AI alike), look for .env files,
  // private keys and provider tokens in what is about to be committed.
  sensitiveCheck: boolean
  // `block` (default) refuses the commit, enforced in main; `warn` asks first.
  sensitiveCheckMode: SensitiveCheckMode
  colorScheme: ColorSchemePreference
  darkSurface: DarkSurface
  /** 源码右侧导航图显示方式：宽缩略图或仅边缘改动色条。 */
  minimapStyle: CodeMinimapStyle
  // Interface, main-process messages and AI replies all follow this one
  // language; `system` resolves from the OS preferred-language list.
  language: LanguagePreference
  // Parent folders offered in the clone destination combobox (most recent first).
  cloneBaseFolders: string[]
  lastCloneBaseFolder: string | null
  // When true, clones land in <base folder>/<account>/<repository> instead of
  // directly in the base folder.
  cloneOrganizeByOwner: boolean
  // When true, the start screen checks recent repository status automatically;
  // false leaves checks to the manual refresh buttons.
  autoRefreshRepos: boolean
  // Name and e-mail per account; a profile with a folder is applied to the
  // repositories below it through includeIf (see main/gitIdentity.ts).
  identityProfiles: IdentityProfile[]
  // Branches the AI assistant may never commit to, push or rewrite, even with
  // approval: it has to create another branch first.
  aiProtectedBranches: string[]
  // Danger-tier AI actions (push, merge, delete branches…) need a second
  // click on the approval card.
  aiConfirmDanger: boolean
  gitinLook: GitinLook
  // 经典造型忽略此值，切回 Bloub 时继续使用上次选择的材质。
  gitinMaterial: GitinMaterialId
  // The light of Gitin's eyes and glow as #rrggbb; null keeps the app's blue,
  // which follows the theme.
  gitinColor: string | null
  // Gitin's body as #rrggbb; null keeps the look's own (white or dark glass).
  gitinBodyColor: string | null
  // Fixed look (`off`), daily scheduled shifts (`schedule`), or random look at 07:00 every N days (`random`).
  gitinShiftMode: GitinShiftMode
  gitinShifts: GitinShiftSlot[]
  gitinRandomIntervalDays: number
  gitinRandomLook: GitinLook | null
  /** Local shift-day key (`YYYY-MM-DD`, day rolls at 07:00) of the last random handover. */
  gitinRandomLastDate: string | null
  // True only on a fresh install, until the welcome screen is finished.
  welcomePending: boolean
}


/** Trimmed, deduplicated (case-sensitive, as Git is), and without names Git would reject outright. */
export function sanitizeBranchList(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  const result: string[] = []
  for (const item of value) {
    if (typeof item !== 'string') continue
    const name = item.trim()
    // `*` only as the trailing prefix wildcard (see isProtectedBranch).
    if (!name || name.startsWith('-') || /[\s~^:?[\\]/.test(name) || name.slice(0, -1).includes('*') || result.includes(name)) continue
    result.push(name)
  }
  return result.slice(0, MAX_PROTECTED_BRANCHES)
}

/**
 * Whether a branch is on the protected list. A trailing `*` matches a prefix
 * (`release/*`), which is how teams usually name the branches they guard.
 */
export function isProtectedBranch(branch: string | null | undefined, protectedBranches: string[]): boolean {
  if (!branch) return false
  return protectedBranches.some((pattern) =>
    pattern.endsWith('*') ? branch.startsWith(pattern.slice(0, -1)) : branch === pattern
  )
}

/** The trailer the backend adds when the user credits the project (src-tauri/src/git/repo.rs). */
export { PROJECT_CO_AUTHOR_TRAILER } from './generated/constants'
