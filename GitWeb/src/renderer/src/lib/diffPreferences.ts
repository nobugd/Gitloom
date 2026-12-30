import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface DiffPreferences {
  viewMode: 'split' | 'unified'
  fullContext: boolean
  highlightWords: boolean
  ignoreWhitespace: boolean
  wrapLines: boolean
}

// 同一窗口内所有差异视图共享偏好，只持久化显示选项，不保存文件内容。
export const useDiffPreferences = create<DiffPreferences>()(persist<DiffPreferences>(() => ({
  viewMode: 'split',
  fullContext: true,
  highlightWords: true,
  ignoreWhitespace: false,
  wrapLines: false
}), { name: 'gitloom.diffPreferences' }))
