import { describe, expect, it } from 'vitest'
import {
  aiUiStrings,
  appSystemPrompt,
  askAsTeacherInstruction,
  commitMessageLanguageInstruction,
  conflictSummaryLanguageInstruction,
  emptyInvestigationMarkdown,
  extractRejectedLargeFiles,
  formatRepoContext,
  investigationFailedMessage,
  investigationFinalPrompt,
  investigationLabels,
  investigationVerifyPrompt,
  investigationWorkerPrompt,
  isEmptyInvestigationMarkdown,
  isInvestigationMarkdown,
  languageInstruction,
  proposeFixMaskedContentError,
  proposeFixMissingFileError,
  proposeFixPrompt,
  proposeFixStaleFileError,
  proposeFixUserMessage,
  reasoningInstruction,
  shouldIncludePrSkills,
  workflowCommentsLanguageInstruction,
  formatFileLocationFacts,
  formatPublishFacts,
  selectScmSkills,
  type PublishFacts
} from '../src/shared/aiPrompts'

const user = (content: string) => ({ role: 'user' as const, content })

describe('Simplified Chinese AI', () => {
  const zh = 'zh-CN'

  it('renders every chat label, dynamic message and suggestion in Chinese', () => {
    const ui = aiUiStrings(zh)
    expect(Object.keys(ui).sort()).toEqual(Object.keys(aiUiStrings('en')).sort())
    expect(ui.chatPlaceholder).toBe('输入消息…')
    expect(ui.examplePrompts).toEqual(['哪些文件被修改了？', '创建一个名为 feature/x 的分支', '提交已暂存的更改'])
    expect(ui.examplePromptsNoRepo).toEqual(['帮我克隆一个仓库', '我有哪些仓库？', '切换到浅色主题'])
    expect(ui.investigationFilesAnalyzed(8, 2)).toBe('已分析 8 个文件 — 2 个失败')
    expect(ui.explainDiffAria('a.ts')).toBe('解释 a.ts 的差异')
    expect(ui.chatClearPendingMessage(3)).toContain('3 个操作等待批准')
    expect(ui.patchPreviewMessage('越界')).toContain('越界 — 确认前不会写入仓库')
    for (const [key, value] of Object.entries(ui)) {
      const rendered = typeof value === 'function' ? value(7, 2) : value
      const texts = typeof rendered === 'string' ? [rendered] : Object.values(rendered)
      for (const text of texts) {
        expect(text, key).toMatch(/\p{Script=Han}/u)
        expect(String(text).replace(/API|AI|Enter|feature\/x/g, ''), key).not.toMatch(/\p{Script=Latin}/u)
      }
    }
  })

  it('routes the actual suggestions and Chinese requests to the matching skills', () => {
    for (const suggestion of aiUiStrings(zh).examplePrompts.slice(1)) {
      expect(selectScmSkills([user(suggestion)])).toEqual(['git-workflow'])
    }
    expect(selectScmSkills([user('解决合并冲突')])).toEqual(['merge-branch'])
    expect(selectScmSkills([user('查找代码负责人')])).toEqual(['codeowners'])
    expect(selectScmSkills([user('分析仓库风险')])).toEqual(['repository-risk'])
    expect(selectScmSkills([user('不小心提交了备份，推送失败')])).toEqual(['unwanted-file'])
    expect(selectScmSkills([user('把项目发布到 GitHub')])).toEqual(['publish-repository'])
    expect(selectScmSkills([user('发布分支')])).not.toContain('publish-repository')
    for (const request of ['审查拉取请求', '在 GitHub 创建合并请求']) {
      expect(shouldIncludePrSkills([user(request)])).toBe(true)
      expect(selectScmSkills([user(request)])).toEqual([])
    }
  })

  it('keeps approval, review, language and reasoning rules', () => {
    for (const rule of [languageInstruction, commitMessageLanguageInstruction, workflowCommentsLanguageInstruction, conflictSummaryLanguageInstruction]) {
      expect(rule(zh)).toContain('简体中文')
    }
    expect(commitMessageLanguageInstruction(zh)).toContain('审查结论')
    expect(appSystemPrompt(zh)).toContain('用户明确批准')
    expect(appSystemPrompt(zh)).toContain('不要删除旧消息')
    expect(askAsTeacherInstruction(zh, '变基')).toMatch(/变基.*不要对仓库执行任何操作/)
    expect(reasoningInstruction(zh, 'off')).toBe('')
    for (const level of ['low', 'medium', 'high', 'xhigh'] as const) {
      expect(reasoningInstruction(zh, level)).toMatch(/思考|推理|分析/)
    }
  })

  it('uses live repository facts and respects branch protection and draft ownership', () => {
    const repo = {
      repoPath: '/repo', branch: 'main', statusLines: '', lastCommits: '',
      upstream: { name: 'origin/main', ahead: 3, behind: 2 },
      protectedBranches: ['main'], onActionsTab: true,
      workflowDraft: { path: 'ci.yml', dirty: true, gitinChanged: false, text: 'name: CI' }
    }
    const context = formatRepoContext(zh, repo)
    expect(context).toContain('origin/main（领先 3 个提交，落后 2 个提交）')
    expect(context).toMatch(/main。即使获得批准，也不得.*create_branch/)
    expect(context).toContain('check_action_versions')
    expect(context).toMatch(/ci.yml，有未保存的更改.*不得保存或提交/)
    expect(context).toContain('已被撤销或丢弃')
    expect(context).toContain('name: CI')
    expect(formatRepoContext(zh, { ...repo, repoPath: null })).toBe('当前未打开仓库。')
  })

  it('preserves investigation evidence, JSON, localized Markdown and incomplete coverage', () => {
    const labels = investigationLabels(zh)
    expect(labels.diffFor('a.ts')).toBe('a.ts 的差异：')
    expect(labels.moreFiles(6)).toContain('6 个文件')
    expect(investigationWorkerPrompt(zh)).toContain('具体输入 → 错误输出')
    expect(investigationWorkerPrompt(zh)).toContain('{"findings":[]}')
    expect(investigationVerifyPrompt(zh)).toContain('{"verdict":"reject"}')
    const empty = emptyInvestigationMarkdown(zh)
    expect(empty).toBe('### 发现\n\n本次提交未发现明确错误。')
    expect(isInvestigationMarkdown(empty)).toBe(true)
    expect(isEmptyInvestigationMarkdown(empty)).toBe(true)
    expect(isEmptyInvestigationMarkdown(`${empty}\n部分失败`)).toBe(false)
    expect(investigationFinalPrompt(zh)).toContain(empty)
    expect(investigationFinalPrompt(zh)).toContain('不能声称没有错误')
    expect(investigationFailedMessage(zh, '超时')).toBe('无法完成本次提交的调查。\n\n超时')
  })

  it('keeps the real fix arguments and explains why unsafe fixes are blocked', () => {
    const finding = { path: 'a.ts', line: 12, priority: 'P1', claim: '越界', description: '索引过大', example: '3 → 4', fix: '检查索引' }
    const prompt = proposeFixUserMessage(zh, finding, 'return a[i]')
    expect(prompt).toContain('文件: a.ts:12\n优先级: P1\n问题: 越界')
    expect(prompt).toContain('示例: 3 → 4\n子代理建议的修复: 检查索引')
    expect(prompt).toContain('return a[i]')
    expect(proposeFixPrompt(zh)).toContain('{"content":"修复后的完整文件"}')
    expect(proposeFixMaskedContentError(zh)).toContain('手动修复')
    expect(proposeFixMissingFileError(zh, finding.path)).toContain('工作树中没有文件“a.ts”')
    expect(proposeFixStaleFileError(zh, finding.path)).toMatch(/a.ts.*重新请求修复/)
  })
})

const GH001_PUSH_ERROR =
  "remote: error: File backup-antes-multiempresa.sql is 520.54 MB; this exceeds GitHub's file size limit of 100.00 MB " +
  'remote: error: GH001: Large files detected. ! [remote rejected] main -> main (pre-receive hook declined) ' +
  "error: failed to push some refs to 'https://github.com/owner/repo.git'"

describe('selectScmSkills — unwanted-file', () => {
  it('loads alone for a GH001 push rejection, even though the text also says push', () => {
    expect(selectScmSkills([user(GH001_PUSH_ERROR)])).toEqual(['unwanted-file'])
  })

  it('loads alone for a plain-language request', () => {
    expect(selectScmSkills([user('commitei sem querer um arquivo muito grande, resolve')])).toEqual(['unwanted-file'])
    expect(selectScmSkills([user('esse arquivo não devia ter sido commitado')])).toEqual(['unwanted-file'])
  })

  it('stays loaded while its tools are in use, after the error scrolls out of view', () => {
    const skills = selectScmSkills([
      user(GH001_PUSH_ERROR),
      user('ok'),
      user('pode seguir'),
      user('sim'),
      user('agora faz o push'),
      { role: 'assistant', content: '', toolCalls: [{ call: { name: 'undo_last_commit' } }] }
    ])
    expect(skills).toEqual(['unwanted-file'])
  })

  it('lets other skills back in when the user moves on to another task', () => {
    const skills = selectScmSkills([
      user(GH001_PUSH_ERROR),
      { role: 'assistant', content: '', toolCalls: [{ call: { name: 'ignore_files' } }] },
      user('agora tenho um conflito no merge da feature')
    ])
    expect(skills).toContain('merge-branch')
  })

  it('drops out once its error and tool calls leave the recent window', () => {
    const skills = selectScmSkills([
      user(GH001_PUSH_ERROR),
      { role: 'assistant', content: '', toolCalls: [{ call: { name: 'ignore_files' } }] },
      user('quem mais mexe no projeto?'),
      user('e os hotspots?'),
      user('quais os riscos?'),
      user('resolve o conflito do merge')
    ])
    expect(skills).not.toContain('unwanted-file')
    expect(skills).toContain('merge-branch')
  })

  it('stays out of everyday Git requests', () => {
    expect(selectScmSkills([user('faz o commit e o push')])).toEqual(['git-workflow'])
    expect(selectScmSkills([user('o push deu erro de non-fast-forward')])).not.toContain('unwanted-file')
  })
})

describe('extractRejectedLargeFiles', () => {
  it('reads the path GitHub named in the GH001 rejection', () => {
    expect(extractRejectedLargeFiles(GH001_PUSH_ERROR)).toEqual(['backup-antes-multiempresa.sql'])
  })

  it('handles folders and several files, without duplicates', () => {
    const text =
      'remote: error: File dumps/a.sql is 120.00 MB; this exceeds GitHub\'s file size limit of 100.00 MB\n' +
      'remote: error: File bin/app.exe is 300.5 MB; this exceeds GitHub\'s file size limit of 100.00 MB\n' +
      'remote: error: File dumps/a.sql is 120.00 MB; this exceeds GitHub\'s file size limit of 100.00 MB'
    expect(extractRejectedLargeFiles(text)).toEqual(['dumps/a.sql', 'bin/app.exe'])
  })

  it('finds nothing in unrelated errors', () => {
    expect(extractRejectedLargeFiles('! [rejected] main -> main (fetch first)')).toEqual([])
  })
})

describe('formatFileLocationFacts', () => {
  const base = {
    path: 'backup.sql',
    upstream: 'origin/main',
    localCommits: [{ shortHash: 'a0381ad', summary: 'Consertando migration' }],
    undoCount: 1,
    onRemote: false,
    existsOnDisk: false,
    ignored: false
  }

  it('states the file is local only, warns about the only copy and names the next tool', () => {
    const text = formatFileLocationFacts('pt-BR', [base])
    expect(text).toContain('SOMENTE')
    expect(text).toContain('a0381ad')
    expect(text).toContain('NÃO está em origin/main')
    expect(text).toContain('única cópia')
    expect(text).toContain('undo_last_commit (1 vez(es)')
  })

  it('moves on to ignore_files once the commit is undone, then to commit/push once ignored', () => {
    const undone = { ...base, localCommits: [], undoCount: 0 }
    expect(formatFileLocationFacts('pt-BR', [undone])).toContain('Próximo passo: ignore_files')
    expect(formatFileLocationFacts('pt-BR', [{ ...undone, ignored: true }])).toContain('Próximo passo: commit')
  })

  it('still undoes the local commits when an earlier version of the path is on the remote', () => {
    const text = formatFileLocationFacts('en', [{ ...base, onRemote: true }])
    expect(text).toContain('An earlier version of backup.sql already exists on origin/main')
    expect(text).toContain('ONLY in local commit(s)')
    expect(text).toContain('Next step: undo_last_commit (1 time(s)')
  })

  it('moves on to ignore_files after the undo even when an earlier version is on the remote', () => {
    const text = formatFileLocationFacts('en', [{ ...base, onRemote: true, localCommits: [], undoCount: 0 }])
    expect(text).toContain('Next step: ignore_files')
    expect(text).not.toContain('Next step: undo_last_commit')
  })

  it('warns about the only copy and recommends the correct local recovery in Chinese', () => {
    const text = formatFileLocationFacts('zh-CN', [{ ...base, onRemote: true, undoCount: 3 }])
    expect(text).toContain('origin/main 的历史中保留了 backup.sql 的旧版本')
    expect(text).toContain('唯一副本')
    expect(text).toMatch(/undo_last_commit 3 次.*backup.sql.*ignore_files/)
  })

  it('is empty with no files', () => {
    expect(formatFileLocationFacts('pt-BR', [])).toBe('')
  })
})

describe('selectScmSkills — publish-repository', () => {
  it('turns on when the user asks to put the repository on GitHub', () => {
    for (const text of [
      'publica esse projeto no GitHub',
      'cria o repositório no github pra mim',
      'sobe isso pro GitHub como privado',
      'publish this repo to GitHub',
      'create a repository on GitHub for this',
      'crea el repositorio en GitHub'
    ]) {
      expect(selectScmSkills([user(text)]), text).toContain('publish-repository')
    }
  })

  it('stays off for branches, pull requests and pushes', () => {
    for (const text of ['publica a branch', 'cria um PR no GitHub', 'faz o push', 'abre um pull request']) {
      expect(selectScmSkills([user(text)]), text).not.toContain('publish-repository')
    }
  })
})

describe('formatPublishFacts', () => {
  const base: PublishFacts = { hasOrigin: false, branch: 'main', commits: 3, uncommitted: 0, githubLogin: 'paulo', folderName: 'loja' }
  const next = (f: Partial<PublishFacts>) => formatPublishFacts('pt-BR', { ...base, ...f }).split('\n').pop()

  it('gives the appropriate Chinese recommendation for each publish state', () => {
    const advice = (facts: Partial<PublishFacts>) => formatPublishFacts('zh-CN', { ...base, ...facts }).split('\n').pop()
    expect(advice({})).toContain('调用 publish_repository')
    expect(advice({ hasOrigin: true })).toContain('推送（push）。不要调用 publish_repository')
    expect(advice({ branch: null })).toContain('先切换到一个分支')
    expect(advice({ commits: 0, uncommitted: 1 })).toContain('获得用户批准后提交')
    expect(advice({ commits: 0 })).toContain('先创建文件并提交')
    expect(advice({ githubLogin: null })).toContain('请用户登录 GitHub')
    expect(advice({ uncommitted: 2 })).toContain('询问用户是否先提交')
    const text = formatPublishFacts('zh-CN', { ...base, commits: 100, uncommitted: 4 })
    expect(text).toMatch(/至少 100 次[\s\S]*4 个文件[\s\S]*@paulo[\s\S]*loja/)
  })

  it('points at the one next step', () => {
    expect(next({})).toBe('- Próximo passo: publish_repository.')
    expect(next({ hasOrigin: true })).toContain('push. Não chame publish_repository')
    expect(next({ commits: 0, uncommitted: 2 })).toContain('commit das mudanças atuais')
    expect(next({ commits: 0 })).toContain('não há nada para publicar')
    expect(next({ githubLogin: null })).toContain('entrar com o GitHub')
    expect(next({ uncommitted: 4 })).toContain('pergunte se ele quer commitar')
    expect(next({ branch: null })).toContain('trocar para uma branch')
  })
})
