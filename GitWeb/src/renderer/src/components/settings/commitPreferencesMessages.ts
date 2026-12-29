import type { Locale } from '../../../../shared/i18n/locales'

const en = {
  project: 'Customize commit messages for this repository',
  globalHint: 'The settings below apply globally. Turn this on to copy them to this repository.',
  localHint: 'The settings below apply only to this repository. Turn this off to remove the override and follow global settings.',
  language: 'Commit language', follow: 'Follow interface', languageHint: 'Choose a language or type a name such as Korean for generated messages.',
  invalidLanguage: 'Use a language name or tag on one line (up to 48 characters). Clear the field to follow the interface.',
  maxLength: 'Commit length limit',
  maxLengthHint: 'Maximum characters for an AI-generated commit message, summary and description included.',
  invalidMaxLength: (min: number, max: number) => `Enter a whole number from ${min} to ${max}.`,
  template: 'Commit template', empty: 'Leave blank to use the default template for the language',
  branch: 'Branch prefix', files: 'File list', insert: 'Insert', preview: 'Example preview',
  hint: 'Use {{summary}} once on the first line. Omitted descriptions are appended automatically.',
  missingSummary: 'Include {{summary}} on the first line.', invalidPlaceholder: 'Check the braces and use only the placeholders above.',
  invalidLayout: 'Use {{summary}} once. Keep {{files}} and {{description}} in the body, with at most one {{description}}.',
  tooLong: 'Limit the template to 4,000 characters.', summary: 'Remember the last branch', description: 'Restore the selection when reopening a repository.',
  save: 'Save', reset: 'Restore defaults', saved: 'Saved', saving: 'Saving…', failed: 'Could not save. Try again.', dirty: 'Unsaved changes'
}

const ja = {
  project: 'このリポジトリのコミットメッセージをカスタマイズ',
  globalHint: '以下は全体設定です。オンにすると、このリポジトリに設定をコピーします。',
  localHint: '以下の設定はこのリポジトリのみに適用されます。オフにすると個別設定を削除し、全体設定に戻ります。',
  language: 'コミット言語', follow: 'インターフェースに合わせる', languageHint: '生成されるコミットメッセージの言語を選択します。「韓国語」のような名前も入力できます。',
  invalidLanguage: '言語名またはタグを1行で入力してください（48文字まで）。空にするとインターフェースに合わせます。',
  maxLength: 'コミットの長さ上限',
  maxLengthHint: 'AI が生成するコミットメッセージの最大文字数（要約と本文を含む）。',
  invalidMaxLength: (min: number, max: number) => `${min}〜${max} の整数を入力してください。`,
  template: 'コミットテンプレート', empty: '空欄の場合はその言語の既定テンプレートを使用',
  branch: 'ブランチ接頭辞', files: 'ファイル一覧', insert: '挿入', preview: 'プレビュー例',
  hint: '{{summary}} は1行目に1回だけ記述します。説明を省略した場合は自動的に追加されます。',
  missingSummary: '1行目に {{summary}} を含めてください。', invalidPlaceholder: '波括弧を確認し、上記のプレースホルダーのみを使用してください。',
  invalidLayout: '{{summary}} は1回のみです。{{files}} と {{description}} は本文に配置し、{{description}} は最大1回です。',
  tooLong: 'テンプレートは4000文字までです。', summary: '前回のブランチを記憶', description: 'リポジトリを開き直したときに選択を復元。',
  save: '保存', reset: '既定に戻す', saved: '保存しました', saving: '保存中…', failed: '保存できませんでした。もう一度お試しください。', dirty: '未保存の変更'
}

export const messages: Record<Locale, typeof en> & { ja: typeof en } = {
  en,
  'zh-CN': {
    project: '为当前仓库单独设置提交信息',
    globalHint: '下方为全局设置。开启后，会将这些设置复制到当前仓库。',
    localHint: '下方设置仅对当前仓库生效。关闭后将删除仓库专属设置，恢复跟随全局设置。',
    language: '提交语言', follow: '跟随界面', languageHint: '选择生成提交信息时使用的语言，也可直接输入名称，如「韩语」。',
    invalidLanguage: '请输入单行语言名或地区标签，最多 48 个字符。清空即可跟随界面。',
    maxLength: '提交长度限制',
    maxLengthHint: 'AI 生成的提交信息最大字符数，包含摘要和描述。',
    invalidMaxLength: (min: number, max: number) => `请输入 ${min} 到 ${max} 之间的整数。`,
    template: '提交模板', empty: '留空使用该语言的默认模板',
    branch: '分支前缀', files: '文件清单', insert: '插入', preview: '示例预览',
    hint: '首行必须包含且仅包含一个 {{summary}}。省略 {{description}} 时会自动追加已有正文。',
    missingSummary: '请在首行加入 {{summary}}。', invalidPlaceholder: '请检查双花括号，并仅使用上方列出的占位符。',
    invalidLayout: '{{summary}} 只能出现一次。{{files}} 和 {{description}} 仅限正文，{{description}} 最多一次。',
    tooLong: '模板最多 4000 个字符。', summary: '记住上次选择的分支', description: '重新打开仓库时恢复上次选择。',
    save: '保存', reset: '恢复默认', saved: '已保存', saving: '保存中…', failed: '保存失败，请重试。', dirty: '有未保存的更改'
  },
  'pt-BR': {
    project: 'Personalizar mensagens de commit deste repositório',
    globalHint: 'As configurações abaixo são globais. Ative para copiá-las para este repositório.',
    localHint: 'As configurações abaixo valem só para este repositório. Desative para removê-las e voltar às configurações globais.',
    language: 'Idioma do commit', follow: 'Usar idioma da interface', languageHint: 'Escolha o idioma das mensagens geradas ou digite um nome, como coreano.',
    invalidLanguage: 'Use um nome ou código de idioma em uma linha (até 48 caracteres). Deixe em branco para seguir a interface.',
    maxLength: 'Limite de tamanho do commit',
    maxLengthHint: 'Máximo de caracteres para uma mensagem de commit gerada pela IA, incluindo resumo e descrição.',
    invalidMaxLength: (min: number, max: number) => `Digite um número inteiro entre ${min} e ${max}.`,
    template: 'Modelo de commit', empty: 'Deixe em branco para usar o modelo padrão do idioma',
    branch: 'Prefixo da branch', files: 'Lista de arquivos', insert: 'Inserir', preview: 'Prévia de exemplo',
    hint: 'Use {{summary}} uma vez na primeira linha. Se omitida, a descrição será adicionada ao final.',
    missingSummary: 'Inclua {{summary}} na primeira linha.', invalidPlaceholder: 'Confira as chaves e use apenas os campos acima.',
    invalidLayout: 'Use {{summary}} uma vez. Coloque {{files}} e {{description}} no corpo e não repita {{description}}.',
    tooLong: 'O modelo aceita até 4.000 caracteres.', summary: 'Lembrar a última branch', description: 'Restaurar a seleção ao reabrir o repositório.',
    save: 'Salvar', reset: 'Restaurar padrões', saved: 'Salvo', saving: 'Salvando…', failed: 'Falha ao salvar. Tente novamente.', dirty: 'Alterações não salvas'
  },
  es: {
    project: 'Personalizar los mensajes de commit de este repositorio',
    globalHint: 'Los ajustes siguientes son globales. Activa esta opción para copiarlos a este repositorio.',
    localHint: 'Los ajustes siguientes solo se aplican a este repositorio. Desactiva esta opción para eliminarlos y volver a los ajustes globales.',
    language: 'Idioma del commit', follow: 'Usar idioma de la interfaz', languageHint: 'Elige el idioma de los mensajes generados o escribe un nombre, como coreano.',
    invalidLanguage: 'Usa un nombre o código de idioma de una sola línea (hasta 48 caracteres). Déjalo vacío para seguir la interfaz.',
    maxLength: 'Límite de longitud del commit',
    maxLengthHint: 'Máximo de caracteres para un mensaje de commit generado por IA, incluidos el resumen y la descripción.',
    invalidMaxLength: (min: number, max: number) => `Escribe un número entero entre ${min} y ${max}.`,
    template: 'Plantilla de commit', empty: 'Déjalo vacío para usar la plantilla predeterminada del idioma',
    branch: 'Prefijo de rama', files: 'Lista de archivos', insert: 'Insertar', preview: 'Vista previa de ejemplo',
    hint: 'Usa {{summary}} una vez en la primera línea. Si omites la descripción, se añadirá al final.',
    missingSummary: 'Incluye {{summary}} en la primera línea.', invalidPlaceholder: 'Revisa las llaves y usa solo los campos mostrados arriba.',
    invalidLayout: 'Usa {{summary}} una vez. Coloca {{files}} y {{description}} en el cuerpo sin repetir {{description}}.',
    tooLong: 'La plantilla admite hasta 4000 caracteres.', summary: 'Recordar la última rama', description: 'Restaurar la selección al volver a abrir el repositorio.',
    save: 'Guardar', reset: 'Restaurar valores predeterminados', saved: 'Guardado', saving: 'Guardando…', failed: 'No se pudo guardar. Inténtalo de nuevo.', dirty: 'Cambios sin guardar'
  },
  ja
}
