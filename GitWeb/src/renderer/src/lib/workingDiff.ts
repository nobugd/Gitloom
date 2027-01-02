import type { WorkingDiff } from '../../../shared/git'

const entries = new Map<string, WorkingDiff>()
const flights = new Map<string, { promise: Promise<WorkingDiff>; preload: boolean }>()
let bytes = 0
let latest = 0

function size(view: WorkingDiff): number {
  return 2 * (view.diffText.length + (view.contents?.oldContent?.length ?? 0) + (view.contents?.newContent?.length ?? 0))
}

function forget(key: string): void {
  const previous = entries.get(key)
  if (previous) bytes -= size(previous)
  entries.delete(key)
}

export function invalidateWorkingDiff(repo?: string, path?: string): void {
  const prefix = repo === undefined ? '' : `${repo}\0${path === undefined ? '' : `${path}\0`}`
  for (const key of entries.keys()) if (key.startsWith(prefix)) forget(key)
  for (const key of flights.keys()) if (key.startsWith(prefix)) flights.delete(key)
  if (repo === undefined) latest++
}

// Two concurrent reads allow a click to overtake a preload. Keep only the latest waiting click.
export function readWorkingDiff(repo: string, path: string, staged: boolean, preload = false): Promise<WorkingDiff | undefined> {
  const key = `${repo}\0${path}\0${staged}`
  const ticket = preload ? latest : ++latest
  const active = flights.get(key)
  if (active) {
    if (!preload) active.preload = false
    return active.promise
  }
  const previous = entries.get(key)
  if (preload && (previous || flights.size)) return Promise.resolve(undefined)
  const foreground = [...flights.values()].filter((flight) => !flight.preload)
  if (!preload && foreground.length >= 2) {
    const resume = (): Promise<WorkingDiff | undefined> | undefined =>
      ticket === latest ? readWorkingDiff(repo, path, staged) : undefined
    return Promise.race(foreground.map((flight) => flight.promise)).then(resume, resume)
  }
  const request = window.api.git.workingDiff(repo, path, staged, previous?.version ?? null).then((result) => {
    const view = result ?? previous
    if (!view) throw new Error('Missing working diff snapshot')
    if (flights.get(key)?.promise === request) {
      forget(key)
      if (view.version !== null) {
        entries.set(key, view)
        bytes += size(view)
        while (entries.size > 32 || bytes > 48 * 1024 * 1024) forget(entries.keys().next().value!)
      }
    }
    return view
  }).finally(() => {
    if (flights.get(key)?.promise !== request) return
    flights.delete(key)
  })
  flights.set(key, { promise: request, preload })
  return request
}
