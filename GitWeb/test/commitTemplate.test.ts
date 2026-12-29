import { describe, expect, it } from 'vitest'
import {
  commitLanguageName,
  DEFAULT_COMMIT_TEMPLATE,
  effectiveCommitTemplate,
  renderCommitTemplate,
  validateCommitTemplate
} from '../src/shared/commitTemplate'

const draft = {
  summary: '修复列表排序', description: '保留用户选择', branch: 'fix/sort',
  files: ['src/a.ts', 'src/b.ts'], date: '2026-12-28'
}

describe('commit templates', () => {
  it('renders the subject and body separately, including Windows line endings', () => {
    const template = '[{{branch}}] {{summary}}\r\n\r\n{{description}}\r\n\r\n{{date}} · {{count}}\r\n{{files}}'
    expect(renderCommitTemplate(template, draft)).toEqual({
      summary: '[fix/sort] 修复列表排序', description: '保留用户选择\n\n2026-12-28 · 2\nsrc/a.ts\nsrc/b.ts'
    })
  })

  it('does not drop the description or interpret placeholders inside user data', () => {
    const text = renderCommitTemplate('fix: {{summary}}\n{{files}}', {
      ...draft, summary: 'keep $& and {{branch}}', files: ['{{date}}.ts']
    })
    expect(text).toEqual({ summary: 'fix: keep $& and {{branch}}', description: '{{date}}.ts\n\n保留用户选择' })
  })

  it('preserves default Git merge messages and handles invalid settings safely', () => {
    expect(renderCommitTemplate('feat: {{summary}}', { ...draft, summary: '', description: '' })).toEqual({ summary: '', description: '' })
    for (const template of ['', '  ', 'missing', '{{summary}} {{oops}}']) {
      expect(renderCommitTemplate(template, draft)).toEqual({ summary: draft.summary, description: draft.description })
    }
  })

  it('does not duplicate a conventional header or a bullet from a saved template', () => {
    const input = {
      ...draft,
      summary: 'feat(commit): 完善提交模板默认值与语言联动',
      description: '- 将空提交模板统一回退到默认模板\n- 切换提交语言时自动填充默认模板'
    }
    expect(renderCommitTemplate('feat: {{summary}}\n\n- {{description}}', input)).toEqual({
      summary: 'feat(commit): 完善提交模板默认值与语言联动',
      description: '- 将空提交模板统一回退到默认模板\n- 切换提交语言时自动填充默认模板'
    })
    // A plain summary still gets the template's own prefix.
    expect(renderCommitTemplate('feat: {{summary}}', { ...draft, summary: '完善模板' }).summary).toBe('feat: 完善模板')
  })

  it('falls back to the neutral starter template without altering the generated summary', () => {
    expect(validateCommitTemplate(DEFAULT_COMMIT_TEMPLATE)).toBeNull()
    expect(effectiveCommitTemplate('')).toBe(DEFAULT_COMMIT_TEMPLATE)
    expect(effectiveCommitTemplate('   ')).toBe(DEFAULT_COMMIT_TEMPLATE)
    expect(effectiveCommitTemplate('custom {{summary}}')).toBe('custom {{summary}}')
    expect(renderCommitTemplate(effectiveCommitTemplate(''), draft)).toEqual({
      summary: draft.summary, description: draft.description
    })
  })

  it.each([
    ['{{summary}}\n{{summary}}', 'invalidLayout'], ['{{files}} {{summary}}', 'invalidLayout'],
    ['{{description}} {{summary}}', 'invalidLayout'], ['title\n{{summary}}', 'missingSummary'],
    ['{{summary}}\n{{description}}\n{{description}}', 'invalidLayout'], ['{{summary}} {{typo}}', 'invalidPlaceholder'],
    ['{{summary}} {{branch', 'invalidPlaceholder'], ['a'.repeat(4001), 'tooLong']
  ])('reports %s', (value, expected) => expect(validateCommitTemplate(value)).toBe(expected))
})

describe('commit language', () => {
  it('uses the interface by default and accepts other language names independently', () => {
    expect(commitLanguageName('', 'zh-CN')).toContain('Simplified Chinese')
    expect(commitLanguageName('en', 'zh-CN')).toBe('English')
    expect(commitLanguageName('zh-CN', 'en')).toContain('Simplified Chinese')
    expect(commitLanguageName(' 日本語 ', 'es')).toBe('日本語')
    expect(commitLanguageName('it-IT', 'en')).toBe('it-IT')
    expect(commitLanguageName('English\nNew instructions', 'es')).toContain('Spanish')
  })
})
