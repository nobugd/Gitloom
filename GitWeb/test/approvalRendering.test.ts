import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'

vi.stubGlobal('navigator', { languages: ['en'] })
vi.stubGlobal('window', { matchMedia: () => ({ matches: false }) })
const { default: Markdown } = await import('../src/renderer/src/components/Markdown')
const { default: ConflictResolver } = await import('../src/renderer/src/components/ConflictResolver')
const { ToolCallCard } = await import('../src/renderer/src/views/AiChatView')

it('审批字段保留文件名原文并转义标签', () => {
  const value = '[notes](other).txt\n<b>name</b>'
  const uiCall = {
    call: { name: 'commit' }, status: 'pending',
    preview: { headline: 'commit', severity: 'write', fields: [{ label: 'files', value }] }
  } as never
  const html = renderToStaticMarkup(createElement(ToolCallCard, { messageId: '1', uiCall }))
  expect(html).toContain('[notes](other).txt\n&lt;b&gt;name&lt;/b&gt;')
  expect(html).not.toContain('href=')
})

it('相同编号的冲突内容变化后替换持有选择的编辑器', () => {
  const content = '<<<<<<< HEAD\nours\n=======\ntheirs\n>>>>>>> main'
  const editor = (text: string) => ConflictResolver({ path: 'a', content: text }).key
  expect(editor(content)).not.toBeNull()
  expect(editor(content)).not.toBe(editor(content.replace('ours', 'changed')))
})

it('只有可信 GitHub 图片自动加载，其他 HTTPS 图片等待确认，AI 图片保持禁用', () => {
  const render = (url: string, images = true) =>
    renderToStaticMarkup(createElement(Markdown, { text: `![pic](${url})`, images }))
  for (const host of ['avatars', 'user-images', 'camo', 'private-user-images']) {
    expect(render(`https://${host}.githubusercontent.com/img`)).toContain('<img')
  }
  const trusted = 'https://github.com/user-attachments/abc'
  expect(render(trusted)).toContain('<img')
  expect(render(trusted, false)).not.toContain('<img')
  for (const host of ['github.com', 'avatars.githubusercontent.com.example.org', 'tracker.example']) {
    const html = render(`https://${host}/private`)
    expect(html).toContain('<button')
    expect(html).toContain(host)
    expect(html).not.toContain('<img')
  }
  expect(render('http://github.com/user-attachments/x')).not.toContain('<img')
})
