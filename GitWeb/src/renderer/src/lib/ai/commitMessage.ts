import { resolveActiveConfig, type AiSettings } from '../../../../shared/ai'
import { commitMessageLanguageInstruction } from '../../../../shared/aiPrompts'
import { sendChatRequest, wholeContent } from './providers'
import { getLocale } from '../i18n'
import { commitLanguageName } from '../../../../shared/commitTemplate'
import type { CommitContext } from '../../../../shared/commitContext'
import { formatLocalCommitContext } from '../../../../shared/commitContext'

export interface GeneratedCommitMessage {
  summary: string
  description: string
}

/** The text inside a ``` fence, when the model wrapped its answer in one. */
export function stripCodeFence(text: string): string {
  if (!text.startsWith('```')) return text
  const firstLineEnd = text.indexOf('\n')
  if (firstLineEnd < 0) return text
  const withoutStart = text.slice(firstLineEnd + 1)
  const endFence = withoutStart.lastIndexOf('```')
  return endFence >= 0 ? withoutStart.slice(0, endFence).trim() : withoutStart.trim()
}

function extractJsonObject(text: string): string {
  const start = text.indexOf('{')
  const end = text.lastIndexOf('}')
  return start >= 0 && end > start ? text.slice(start, end + 1) : text
}

function decodeJsonString(value: string): string {
  try {
    return JSON.parse(`"${value}"`)
  } catch {
    return value.replace(/\\n/g, '\n').replace(/\\"/g, '"')
  }
}

// Regex-based key extraction for JSON a smaller/local model got almost
// right but broke (unescaped quotes, trailing commas, etc.) — ported from
// AiCommitMessageService.TryParseMalformedJsonSuggestion so a broken
// response still yields a usable message instead of an error.
function tryParseMalformedJson(content: string): GeneratedCommitMessage | null {
  const summaryMatch = content.match(/"summary"\s*:\s*"((?:\\.|[^"\\])*)"/s)
  const descriptionMatch = content.match(/"description"\s*:\s*"((?:\\.|[^"\\])*)"/s)
  if (!summaryMatch && !descriptionMatch) return null

  const summary = summaryMatch ? decodeJsonString(summaryMatch[1]).trim() : ''
  const descriptionParts: string[] = []

  if (descriptionMatch) {
    const description = decodeJsonString(descriptionMatch[1]).trim()
    if (description) descriptionParts.push(description)

    const tail = content.slice((descriptionMatch.index ?? 0) + descriptionMatch[0].length)
    for (const match of tail.matchAll(/"((?:\\.|[^"\\])*)"/gs)) {
      const value = decodeJsonString(match[1])
      if (!value.trim()) {
        if (descriptionParts.length > 0 && descriptionParts[descriptionParts.length - 1] !== '') descriptionParts.push('')
        continue
      }
      descriptionParts.push(value.trim())
    }
  }

  const description = descriptionParts.join('\n').trim()
  if (!summary && !description) return null
  return { summary, description }
}

// Models reliably ignore the "no backticks" prompt instruction often enough
// that it needs a mechanical backstop — swap them for single quotes rather
// than trust the model to follow style instructions on its own.
function replaceBackticks(text: string): string {
  return text.replace(/`/g, "'")
}

function extractJson(text: string): GeneratedCommitMessage {
  const content = stripCodeFence(text.trim())
  const jsonText = extractJsonObject(content)

  const result = ((): GeneratedCommitMessage => {
    try {
      const parsed = JSON.parse(jsonText)
      return { summary: String(parsed.summary ?? '').trim(), description: String(parsed.description ?? '').trim() }
    } catch {
      const malformed = tryParseMalformedJson(content)
      if (malformed) return malformed

      const lines = content.split('\n').filter((l) => l.trim())
      return { summary: lines[0] ?? '', description: lines.slice(1).join('\n') }
    }
  })()

  return { summary: replaceBackticks(result.summary), description: replaceBackticks(result.description) }
}

// A conventional header plus a bullet-only body: close enough to human-written
// commits to review at a glance, instead of a generic one-liner.
function buildPrompt(
  context: CommitContext,
  commitLanguage: string,
  maxDiffChars: number,
  maxLength: number | null
): string {
  const locale = getLocale()
  const languageInstruction = commitLanguage.trim()
    ? `Write summary and description in ${commitLanguageName(commitLanguage, locale)}.`
    : commitMessageLanguageInstruction(locale)
  const lengthRule = maxLength == null
    ? ''
    : `\n- Keep the entire commit message (summary, blank line, and description together) within ${maxLength} characters, counting letters, punctuation, spaces, and bullet markers.`

  return `Analyze the local Git changes below and generate a commit message for this repository.

Requirements:
- Return only valid JSON.
- JSON shape: {"summary":"...","description":"..."}
- summary must be one Conventional Commits header line: <type>(<scope>): <sentence>, or <type>: <sentence> when no scope fits.
- Choose the type from feat, fix, docs, style, refactor, perf, test, build, ci, chore, revert, matching the dominant change.
- Pick a short lowercase scope naming the affected module, directory, or component; omit the scope when nothing specific fits.
- The sentence after the prefix must be in the selected language, concise, specific, and keep the whole header at most 72 characters.
- If the selected language is pt-BR, write the sentence part with a past participle verb form such as "Adicionado", "Atualizado", or "Removido", not an infinitive like "Adicionar". If it is Spanish, likewise use "Añadido", "Actualizado", or "Eliminado", not "Añadir".
- description must be concise "- " bullet lines (at most 8), useful for a real commit review rather than a terse changelog.${lengthRule}
- Fold user-facing impact (behavior, safety, configuration, workflow) into the relevant bullet instead of a separate closing sentence.
- Mention important files/classes/settings only when they clarify what changed.
- Cover all meaningful changes in the diff; avoid generic wording.
- Prefer behavior and user/developer impact over low-level implementation trivia.
- Do not invent changes that are not visible in the diff.
- Do not include reasoning, analysis notes, markdown fences, or <think> tags.
- Never use backticks. Wrap file names, class names, and code identifiers in single quotes instead, e.g. 'AiRequestError' not \`AiRequestError\`.
- ${languageInstruction}
- Do not wrap the JSON in markdown.

${formatLocalCommitContext(context, maxDiffChars)}`
}

/** Keep a generated message within the configured total character budget. */
export function limitCommitMessage(
  message: GeneratedCommitMessage,
  maxLength: number | null | undefined
): GeneratedCommitMessage {
  if (maxLength == null || !Number.isFinite(maxLength) || maxLength <= 0) return message
  const limit = Math.floor(maxLength)
  const summary = Array.from(message.summary)
  if (summary.length >= limit) {
    return { summary: summary.slice(0, limit).join('').trimEnd(), description: '' }
  }
  if (!message.description || summary.length + 2 >= limit) {
    return { summary: message.summary, description: '' }
  }
  const remaining = limit - summary.length - 2
  const description = Array.from(message.description)
  if (description.length <= remaining) return message
  let clipped = description.slice(0, remaining).join('').trimEnd()
  const lastNewline = clipped.lastIndexOf('\n')
  if (lastNewline > 0) clipped = clipped.slice(0, lastNewline).trimEnd()
  return { summary: message.summary, description: clipped }
}

export async function generateCommitMessage(
  settings: AiSettings,
  apiKey: string,
  context: CommitContext,
  commitLanguage = '',
  maxLength: number | null = null
): Promise<GeneratedCommitMessage> {
  const prompt = buildPrompt(context, commitLanguage, settings.maxDiffChars, maxLength)

  const response = await sendChatRequest(resolveActiveConfig(settings), apiKey, [
    { role: 'system', content: 'You write accurate Git commit messages.' },
    { role: 'user', content: prompt }
  ])

  return limitCommitMessage(extractJson(wholeContent(response)), maxLength)
}
