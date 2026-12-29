import { SUPPORTED_LOCALES, resolveLocale, type Locale } from './locales'
import main from './messages/main'
import settings from './messages/settings'
import common from './messages/common'
import topBar from './messages/topBar'
import about from './messages/about'
import actions from './messages/actions'
import initial from './messages/initial'
import changes from './messages/changes'
import history from './messages/history'
import stashes from './messages/stashes'
import dashboard from './messages/dashboard'
import pullRequests from './messages/pullRequests'
import publish from './messages/publish'
import aiSettings from './messages/aiSettings'
import clone from './messages/clone'
import collaborators from './messages/collaborators'
import githubLogin from './messages/githubLogin'
import graph from './messages/graph'
import graphTools from './messages/graphTools'
import inbox from './messages/inbox'
import ui from './messages/ui'
import security from './messages/security'
import stores from './messages/stores'
import tools from './messages/tools'
import welcome from './messages/welcome'

export * from './locales'

// Each namespace types its translations against pt-BR.
const namespaces = {
  about,
  actions,
  aiSettings,
  changes,
  clone,
  collaborators,
  common,
  dashboard,
  githubLogin,
  graph,
  graphTools,
  history,
  inbox,
  initial,
  main,
  publish,
  pullRequests,
  security,
  settings,
  stashes,
  stores,
  tools,
  topBar,
  ui,
  welcome
}

type Namespaces = typeof namespaces
export type Messages = { [K in keyof Namespaces]: Namespaces[K]['pt-BR'] }

const cache = new Map<Locale, Messages>()

export function getMessages(locale: Locale): Messages {
  locale = resolveLocale([locale])
  let messages = cache.get(locale)
  if (!messages) {
    messages = Object.fromEntries(
      Object.entries(namespaces).map(([name, byLocale]) => [name, byLocale[locale]])
    ) as Messages
    cache.set(locale, messages)
  }
  return messages
}

/** Every translation of one message, for matching text that crossed IPC. */
export function allTranslations<T>(pick: (messages: Messages) => T): T[] {
  return SUPPORTED_LOCALES.map((locale) => pick(getMessages(locale)))
}

export * from './formatters'
