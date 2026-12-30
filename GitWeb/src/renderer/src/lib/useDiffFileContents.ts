import { useEffect, useMemo, useRef, useState } from 'react'
import type { DiffFileContents, DiffFileSource } from '../../../shared/git'

export function useDiffFileContents(
  repoPath: string | null, filePath: string | null, source: DiffFileSource, refName: string | null,
  // 暂存单个区块后文件路径不变，用最新补丁触发重新读取。
  patch?: string
): { contents: DiffFileContents | null; loading: boolean } {
  const request = useRef(0)
  const key = useMemo(() => ({ repoPath, filePath, source, refName, patch }), [repoPath, filePath, source, refName, patch])
  const [result, setResult] = useState<{ key: object; contents: DiffFileContents | null }>()

  useEffect(() => {
    if (!repoPath || !filePath) return
    const id = ++request.current
    let cancelled = false
    // 宿主请求不能中途撤回，卸载或切换文件后丢弃旧结果。读取失败时保留补丁视图。
    function finish(contents: DiffFileContents | null): void {
      if (!cancelled && request.current === id) setResult({ key, contents })
    }
    window.api.git.diffFileContents(repoPath, filePath, source, refName).then(finish, () => finish(null))
    return () => { cancelled = true }
  }, [repoPath, filePath, source, refName, key])

  return result?.key === key ? { contents: result.contents, loading: false }
    : { contents: null, loading: Boolean(repoPath && filePath) }
}
