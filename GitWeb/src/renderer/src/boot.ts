import { startTauriBackend } from '@backend'
import { useAppSettingsStore } from './store/appSettingsStore'
import { loadLocale } from './lib/catalog'

// 先安装桌面桥接或浏览器预览接口，再按已保存的语言准备首屏。
await startTauriBackend()
if (!window.api) await import('./browserApiStub')
const store = useAppSettingsStore.getState()
try {
  await store.loadSettings()
} catch (err) {
  console.error('启动时加载设置失败，使用系统语言', err)
  await loadLocale(store.systemLocale)
}
await import('./main')
