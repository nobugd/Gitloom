import { getMessages, SUPPORTED_LOCALES } from '../src/shared/i18n'
import { catalogs } from '../src/renderer/src/lib/catalog'

// 单元测试会跳过 boot 并直接写入不同语言的 store 快照。
for (const locale of SUPPORTED_LOCALES) catalogs.set(locale, getMessages(locale))
