import { useEffect, useState } from 'react'
import { isTauri } from '@tauri-apps/api/core'
import { getCurrentWindow } from '@tauri-apps/api/window'
import { create } from 'zustand'
import { useT } from '../../lib/i18n'
import ConfirmDialog from '../ConfirmDialog'

// 只在当前窗口内保存脏文件，不把仓库源码落到浏览器存储。保存成功或撤销到原文即移除。
interface Draft {
  original: string
  value: string
  saving?: Promise<void>
  error?: string
}
export const useFileDrafts = create<Map<string, Draft>>(() => new Map())

export function setFileDraft(key: string, draft?: Draft): void {
  const next = new Map(useFileDrafts.getState())
  if (draft) next.set(key, draft)
  else next.delete(key)
  useFileDrafts.setState(next, true)
}

export default function FileDraftGuard(): JSX.Element | null {
  const drafts = useFileDrafts()
  const dirty = drafts.size > 0
  const [close, setClose] = useState<(() => void) | null>(null)
  const { actions } = useT()

  useEffect(() => {
    if (!dirty) return
    function warn(event: BeforeUnloadEvent): void {
      event.preventDefault()
      event.returnValue = true
    }
    window.addEventListener('beforeunload', warn)
    // Tauri 的原生关闭按钮和 Alt+F4 都走此事件。确认后先撤下监听，再走普通关闭流程。
    const win = isTauri() ? getCurrentWindow() : null
    const listening = win?.onCloseRequested((event) => {
      event.preventDefault()
      if ([...useFileDrafts.getState().values()].some((draft) => draft.saving)) return
      setClose(() => async () => {
        const unlisten = await listening
        unlisten?.()
        window.removeEventListener('beforeunload', warn)
        await win.close()
      })
    })
    return () => {
      window.removeEventListener('beforeunload', warn)
      void listening?.then((unlisten) => unlisten())
    }
  }, [dirty])

  if (!dirty || !close) return null
  return <ConfirmDialog open danger title={actions.discardTitle}
    message={[...drafts.keys()].map((key) => key.replace('\0', ' / ')).join('、')}
    confirmLabel={actions.discardConfirm} cancelLabel={actions.keepEditing} onConfirm={close} onCancel={() => setClose(null)} />
}
