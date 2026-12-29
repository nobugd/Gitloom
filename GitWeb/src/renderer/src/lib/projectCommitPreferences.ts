import React, { useMemo } from 'react'
import { validateCommitTemplate } from '../../../shared/commitTemplate'
import { MAX_COMMIT_MAX_LENGTH, MIN_COMMIT_MAX_LENGTH, type AppSettings } from '../../../shared/settings'
import { pathKey } from './path'

export type Preferences = Pick<AppSettings, 'commitTemplate' | 'commitLanguage' | 'commitMaxLength'>

export function validCommitLanguage(value: string): boolean {
  const name = value.trim()
  return value === '' || (name !== 'system' && Array.from(value).length <= 48 &&
    !/[\p{Cc}\p{Zl}\p{Zp}]/u.test(value) && /^[\p{L}\p{M}][\p{L}\p{M}\p{N} .()（）_-]*$/u.test(name))
}

function key(repoPath: string): string {
  return `commitPreferences:${pathKey(repoPath)}`
}

function read(repoPath: string | null): string | null {
  try {
    return repoPath && typeof localStorage !== 'undefined' ? localStorage.getItem(key(repoPath)) : null
  } catch {
    return null
  }
}

function parse(raw: string | null): Preferences | null {
  if (!raw) return null
  try {
    const { commitLanguage, commitTemplate, commitMaxLength } = JSON.parse(raw)
    if (typeof commitLanguage !== 'string' || !validCommitLanguage(commitLanguage) ||
        typeof commitTemplate !== 'string' || validateCommitTemplate(commitTemplate) ||
        !Number.isInteger(commitMaxLength) || commitMaxLength < MIN_COMMIT_MAX_LENGTH || commitMaxLength > MAX_COMMIT_MAX_LENGTH) return null
    return { commitLanguage, commitTemplate, commitMaxLength }
  } catch {
    return null
  }
}

export function projectCommitPreferences(repoPath: string): Preferences | null {
  return parse(read(repoPath))
}

// Storage events only reach other windows. Notify mounted views in this one too.
const listeners = new Set<() => void>()
function subscribe(listener: () => void): () => void {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

export function useProjectCommitPreferences(repoPath: string | null): Preferences | null {
  const raw = React.useSyncExternalStore(subscribe, () => read(repoPath), () => null)
  return useMemo(() => parse(raw), [raw])
}

export function saveProjectCommitPreferences(repoPath: string, preferences: Preferences | null): void {
  if (preferences) {
    const { commitLanguage, commitTemplate, commitMaxLength } = preferences
    localStorage.setItem(key(repoPath), JSON.stringify({ commitLanguage, commitTemplate, commitMaxLength }))
  } else {
    localStorage.removeItem(key(repoPath))
  }
  for (const listener of listeners) listener()
}
