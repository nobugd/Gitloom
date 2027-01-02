import { useEffect, useMemo, useState } from 'react'
import type { WorkingDiff } from '../../../shared/git'
import { buildDiff, unpackDiff } from './diffModel'

type Args = Parameters<typeof buildDiff>
type Sections = ReturnType<typeof buildDiff>
type Model = { options: string; sections: Sections; bytes: number }
const recent = new Map<WorkingDiff, Model>()
let idle: Worker | undefined

function prepare(snapshot: WorkingDiff | null | undefined, args: Args): { sections?: Sections; finish: (sections: Sections) => Sections } {
  const [patch, path, before, after, full, ignore, actions] = args
  const options = `${path}\0${full}:${ignore}:${actions}`
  const cached = snapshot && recent.get(snapshot)
  const length = patch.length + (before?.length ?? 0) + (after?.length ?? 0)
  function finish(sections: Sections): Sections {
    if (snapshot) {
      // Approximate the row objects, both layouts and syntax tokens in addition to the source.
      const bytes = length * 12 + sections.reduce((sum, s) => sum + s.file.unifiedLineLength * 2048, 0)
      recent.delete(snapshot)
      recent.set(snapshot, { options, sections, bytes })
      let total = 0
      for (const model of recent.values()) total += model.bytes
      while (recent.size > 5 || total > 48 * 1024 * 1024) {
        const oldest = recent.keys().next().value!
        total -= recent.get(oldest)!.bytes
        recent.delete(oldest)
      }
    }
    return sections
  }
  if (cached && cached.options === options) return { sections: finish(cached.sections), finish }
  if (snapshot && length >= 16 * 1024 && typeof Worker !== 'undefined') return { finish }
  return { sections: finish(buildDiff(...args)), finish }
}

export function useDiffModel(snapshot: WorkingDiff | null | undefined, args: Args): Sections | undefined {
  const [patch, path, before, after, full, ignore, actions] = args
  const request = useMemo(() => {
    const input: Args = [patch, path, before, after, full, ignore, actions]
    return { input, ...prepare(snapshot, input) }
  }, [snapshot, patch, path, before, after, full, ignore, actions])
  const [ready, setReady] = useState<{ request: typeof request; sections: Sections }>()
  useEffect(() => {
    if (request.sections) return
    let worker: Worker | undefined
    function fallback(): void {
      cleanup()
      worker?.terminate()
      worker = undefined
      setReady({ request, sections: request.finish(buildDiff(...request.input)) })
    }
    function receive({ data }: MessageEvent<Parameters<typeof unpackDiff>[0]>): void {
      if (!worker) return
      cleanup()
      idle?.terminate()
      idle = worker
      worker = undefined
      setReady({ request, sections: request.finish(unpackDiff(data, request.input)) })
    }
    function cleanup(): void {
      worker?.removeEventListener('message', receive)
      worker?.removeEventListener('error', fallback)
      worker?.removeEventListener('messageerror', fallback)
    }
    try {
      worker = idle ?? new Worker(new URL('./diff.worker.ts', import.meta.url), { type: 'module' })
      idle = undefined
      worker.addEventListener('message', receive)
      worker.addEventListener('error', fallback)
      worker.addEventListener('messageerror', fallback)
      worker.postMessage(request.input, [])
    } catch {
      fallback()
    }
    return () => {
      worker?.terminate()
      worker = undefined
    }
  }, [request])
  return request.sections ?? (ready?.request === request ? ready.sections : undefined)
}
