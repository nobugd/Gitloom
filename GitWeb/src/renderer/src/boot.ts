import { startTauriBackend } from '@backend'
import { useAppSettingsStore } from './store/appSettingsStore'
import { loadLocale } from './lib/catalog'

// 先安装桌面桥接或浏览器预览接口，再按已保存的语言准备首屏。
try {
  await startTauriBackend()
  if (!window.api) await import('./browserApiStub')
  const store = useAppSettingsStore.getState()
  try {
    await store.loadSettings()
  } catch (err) {
    console.error('启动时加载设置失败，使用系统语言', err)
    try {
      await loadLocale(store.systemLocale)
    } catch (localeError) {
      if (store.systemLocale === 'en') throw localeError
      await loadLocale('en')
      useAppSettingsStore.setState({ systemLocale: 'en' })
    }
  }
  await import('./main')
} catch (err) {
  console.error('启动失败', err)
  // 所有资源均无法加载时不再依赖 React 或语言包。
  const root = document.getElementById('root')
  if (root) {
    root.setAttribute('role', 'alert')
    root.textContent = 'Gitloom 启动失败，请重新加载。 / Gitloom could not start. Please reload.'
  }
}
