import { lazy } from 'react'

// 标准布局和工作台共享同一份按需加载的视图。
export const HistoryView = lazy(() => import('./HistoryView'))
export const StashesView = lazy(() => import('./StashesView'))
