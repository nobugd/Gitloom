import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  Loader2,
  RefreshCw,
  Search
} from 'lucide-react'
import { useRepoStore } from '../store/repoStore'
import { useWorkbenchLayoutStore } from '../store/workbenchLayoutStore'
import { buildPathTree, type PathTreeNode } from '../lib/pathTree'
import { basename } from '../lib/path'
import { isConflicted, type StatusEntry } from '../../../shared/git'
import { useT } from '../lib/i18n'

const CODE_EXTENSIONS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'mjs',
  'cjs',
  'vue',
  'svelte',
  'rs',
  'go',
  'py',
  'java',
  'kt',
  'c',
  'cpp',
  'h',
  'hpp',
  'cs',
  'css',
  'scss',
  'html',
  'json',
  'toml',
  'yaml',
  'yml',
  'sh',
  'ps1',
  'sql'
])

function isCodeFile(name: string): boolean {
  const dot = name.lastIndexOf('.')
  if (dot <= 0) return false
  return CODE_EXTENSIONS.has(name.slice(dot + 1).toLowerCase())
}

function entryStatusCode(entry: StatusEntry): string {
  if (isConflicted(entry)) return '!'
  if (entry.index === '?' && entry.worktree === '?') return 'U'
  const raw = entry.worktree !== ' ' ? entry.worktree : entry.index
  return raw === ' ' || raw === '?' ? 'M' : raw
}

function statusInkClass(code?: string): string {
  if (!code) return ''
  if (code === 'A') return 'text-success-green'
  if (code === 'D') return 'text-danger-red'
  if (code === '!' || code === 'M') return 'text-warning-amber'
  if (code === 'U') return 'text-command-blue'
  return 'text-secondary-text'
}

const DEPTH_STEP = 18
const BASE_PAD = 8

export default function ProjectExplorer(): JSX.Element {
  const repoPath = useRepoStore((s) => s.currentRepoPath)
  const status = useRepoStore((s) => s.status)
  const selectedFile = useWorkbenchLayoutStore((s) => s.selectedProjectFile)
  const setSelectedFile = useWorkbenchLayoutStore((s) => s.setSelectedProjectFile)
  const t = useT().topBar

  const [files, setFiles] = useState<string[]>([])
  const [loading, setLoading] = useState(false)
  const [query, setQuery] = useState('')
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(() => new Set())
  const requestIdRef = useRef(0)

  const loadFiles = useCallback(async () => {
    if (!repoPath) return
    const reqId = ++requestIdRef.current
    setLoading(true)
    try {
      const list = await window.api.git.listFiles(repoPath)
      if (reqId !== requestIdRef.current) return
      setFiles(list)
    } catch {
      if (reqId === requestIdRef.current) setFiles([])
    } finally {
      if (reqId === requestIdRef.current) setLoading(false)
    }
  }, [repoPath])

  useEffect(() => {
    if (!repoPath) return
    const reqId = ++requestIdRef.current
    let active = true
    window.api.git
      .listFiles(repoPath)
      .then((list) => {
        if (active && reqId === requestIdRef.current) setFiles(list)
      })
      .catch(() => {
        if (active && reqId === requestIdRef.current) setFiles([])
      })
    return () => {
      active = false
    }
  }, [repoPath])

  const statusMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const entry of status?.entries ?? []) {
      map.set(entry.path, entryStatusCode(entry))
    }
    return map
  }, [status])

  const needle = query.trim().toLowerCase()
  const filteredFiles = useMemo(
    () => (needle ? files.filter((p) => p.toLowerCase().includes(needle)) : files),
    [files, needle]
  )

  const tree = useMemo(
    () =>
      buildPathTree(filteredFiles, (p) => p, {
        foldersFirst: true,
        isPinned: (p) => statusMap.has(p)
      }),
    [filteredFiles, statusMap]
  )

  const repoName = repoPath ? basename(repoPath) : t.projectFiles

  function toggleFolder(path: string): void {
    setExpandedFolders((prev) => {
      const next = new Set(prev)
      if (next.has(path)) next.delete(path)
      else next.add(path)
      return next
    })
  }

  function renderNodes(nodes: PathTreeNode<string>[], depth: number): JSX.Element[] {
    return nodes.map((node) => {
      const padLeft = BASE_PAD + depth * DEPTH_STEP
      if (node.kind === 'folder') {
        const expanded = needle ? true : expandedFolders.has(node.path)
        return (
          <li key={`dir:${node.path}`}>
            <button
              type="button"
              onClick={() => toggleFolder(node.path)}
              aria-expanded={expanded}
              style={{ paddingLeft: padLeft }}
              className="nl-tree-row w-full text-left text-[12.5px] text-secondary-text hover:text-primary-text"
            >
              <span className="flex items-center justify-center text-tertiary-text">
                {expanded ? <ChevronDown size={13} aria-hidden /> : <ChevronRight size={13} aria-hidden />}
              </span>
              <span className="flex items-center justify-center text-tertiary-text">
                {expanded ? (
                  <FolderOpen size={13.5} strokeWidth={1.6} aria-hidden />
                ) : (
                  <Folder size={13.5} strokeWidth={1.6} aria-hidden />
                )}
              </span>
              <span className="truncate text-primary-text/90">{node.name}</span>
              <span className="flex items-center gap-1 pr-1">
                {node.containsPinned && <span className="size-1.5 rounded-full bg-warning-amber" aria-hidden />}
                <span className="text-[10.5px] tabular-nums text-tertiary-text/75">{node.count}</span>
              </span>
              <span aria-hidden />
            </button>
            {expanded && (
              <div className="nl-tree-group">
                <span className="nl-tree-guide" style={{ left: padLeft + 7 }} aria-hidden />
                <ul className="flex flex-col">{renderNodes(node.children, depth + 1)}</ul>
              </div>
            )}
          </li>
        )
      }

      const filePath = node.fullPath
      const code = statusMap.get(filePath)
      const active = selectedFile === filePath
      const FileIcon = isCodeFile(node.name) ? FileCode2 : FileText

      return (
        <li key={`file:${filePath}`}>
          <button
            type="button"
            onClick={() => setSelectedFile(filePath)}
            style={{ paddingLeft: padLeft }}
            title={filePath}
            aria-current={active ? 'true' : undefined}
            className={`nl-tree-row w-full text-left text-[12.5px] ${active ? 'is-active text-primary-text font-medium' : 'text-secondary-text hover:text-primary-text'}`}
          >
            <span aria-hidden />
            <span className="flex items-center justify-center text-tertiary-text">
              <FileIcon size={13} strokeWidth={1.6} aria-hidden />
            </span>
            <span className={`truncate ${code ? statusInkClass(code) : ''}`}>{node.name}</span>
            {code ? (
              <span className={`pr-1 font-mono text-[10px] font-semibold ${statusInkClass(code)}`}>{code}</span>
            ) : (
              <span aria-hidden />
            )}
            <span aria-hidden />
          </button>
        </li>
      )
    })
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden">
      <div className="flex shrink-0 items-center gap-1 border-b border-default-border px-2 py-1.5">
        <label className="field flex h-[26px] min-w-0 flex-1 items-center gap-1.5 px-2 py-0">
          <Search size={12} className="shrink-0 text-tertiary-text" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.filterProjectFiles}
            aria-label={t.filterProjectFiles}
            className="min-w-0 flex-1 bg-transparent text-caption text-primary-text outline-none placeholder:text-tertiary-text"
          />
        </label>
        <button
          type="button"
          onClick={() => setExpandedFolders(new Set())}
          disabled={expandedFolders.size === 0}
          title={t.collapseAllFolders}
          aria-label={t.collapseAllFolders}
          className="flex size-[26px] shrink-0 items-center justify-center rounded-sm text-secondary-text transition-colors hover:bg-hover-overlay hover:text-primary-text disabled:opacity-35"
        >
          <ChevronsDownUp size={13} aria-hidden />
        </button>
        <button
          type="button"
          onClick={() => void loadFiles()}
          disabled={loading}
          title={t.refreshFiles}
          aria-label={t.refreshFiles}
          className="flex size-[26px] shrink-0 items-center justify-center rounded-sm text-secondary-text transition-colors hover:bg-hover-overlay hover:text-primary-text disabled:opacity-40"
        >
          <RefreshCw size={12.5} className={loading ? 'animate-spin' : undefined} aria-hidden />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-1 py-1.5">
        {loading && files.length === 0 ? (
          <div className="flex items-center justify-center gap-1.5 py-8 text-caption text-tertiary-text">
            <Loader2 size={13} className="animate-spin" aria-hidden />
            {t.loadingFile}
          </div>
        ) : filteredFiles.length === 0 ? (
          <p className="px-2.5 py-4 text-center text-caption text-tertiary-text">{t.noProjectFiles}</p>
        ) : (
          <div>
            <div className="mb-0.5 flex h-6 items-center gap-1.5 px-1.5 text-[12px] font-semibold text-primary-text/90">
              <FolderOpen size={13} className="shrink-0 text-tertiary-text" aria-hidden />
              <span className="min-w-0 flex-1 truncate">{repoName}</span>
              <span className="shrink-0 text-[10.5px] font-normal tabular-nums text-tertiary-text">
                {filteredFiles.length}
              </span>
            </div>
            <div className="nl-tree-group">
              <span className="nl-tree-guide" style={{ left: 11 }} aria-hidden />
              <ul className="flex flex-col">{renderNodes(tree, 1)}</ul>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
