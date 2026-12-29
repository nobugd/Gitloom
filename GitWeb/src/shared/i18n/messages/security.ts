// Sensitive-file check: kind labels, the pre-commit dialog and the texts the
// AI commit tool shows or hands to the model.
import type { SensitiveKind } from '../../sensitiveFiles'

const ptBR = {
  kinds: {
    envFile: 'Arquivo de ambiente (.env)',
    privateKeyFile: 'Arquivo de chave privada',
    sshKey: 'Chave SSH privada',
    keystore: 'Repositório de certificados',
    credentialsFile: 'Arquivo de credenciais',
    privateKey: 'Chave privada',
    githubToken: 'Token do GitHub',
    gitlabToken: 'Token do GitLab',
    awsKey: 'Chave de acesso da AWS',
    openaiKey: 'Chave de API da OpenAI',
    anthropicKey: 'Chave de API da Anthropic',
    googleKey: 'Chave de API do Google',
    slackToken: 'Token do Slack',
    stripeKey: 'Chave da Stripe',
    npmToken: 'Token do npm',
    genericSecret: 'Senha ou segredo no código'
  } as Record<SensitiveKind, string>,
  line: (line: number) => `linha ${line}`,
  warnTitle: 'Possíveis segredos neste commit',
  blockTitle: 'Commit bloqueado: arquivos sensíveis',
  warnLead:
    'Estes arquivos costumam guardar senhas, chaves ou tokens. Depois do push, quem tiver acesso ao repositório pode vê-los, e tirá-los do histórico é difícil.',
  blockLead: 'A verificação de segurança está configurada para bloquear. Tire estes arquivos do commit para continuar.',
  contentTip: 'Token dentro do código: apague-o e leia o valor de uma variável de ambiente.',
  unstage: 'Tirar do commit',
  ignore: 'Adicionar ao .gitignore',
  ignorePreview: 'Entra no .gitignore:',
  codeOnlyUnstaged: (files: string) =>
    `${files}: só sai do commit. É código, e colocá-lo no .gitignore esconderia o arquivo do Git.`,
  commitAnyway: 'Commitar mesmo assim',
  settingsLink: 'Configurações de segurança',
  aiCardLead: 'O assistente tentou fazer o commit, mas estes arquivos parecem guardar senhas, chaves ou tokens.',
  doneUnstaged: 'Arquivos tirados do commit. Peça o commit de novo ao assistente.',
  doneIgnored: 'Arquivos adicionados ao .gitignore e tirados do commit. Peça o commit de novo ao assistente.',
  more: (count: number) => `e mais ${count}`,
  aiWarning: (list: string) => `Possíveis arquivos sensíveis neste commit: ${list}. Revise antes de aprovar.`,
  scanPartial: 'Verificação parcial: parte do conteúdo não foi lida (limite de arquivos, de tamanho ou de commits).',
  aiBlocked: (list: string) =>
    `Commit bloqueado pela verificação de segurança (Configurações › Segurança): ${list}. Sugira tirar esses arquivos do commit — ignore_files para arquivos como .env — ou remover o segredo do código. Nunca repita o valor de um segredo.`
}

type M = typeof ptBR

const en: M = {
  kinds: {
    envFile: 'Environment file (.env)',
    privateKeyFile: 'Private key file',
    sshKey: 'Private SSH key',
    keystore: 'Certificate store',
    credentialsFile: 'Credentials file',
    privateKey: 'Private key',
    githubToken: 'GitHub token',
    gitlabToken: 'GitLab token',
    awsKey: 'AWS access key',
    openaiKey: 'OpenAI API key',
    anthropicKey: 'Anthropic API key',
    googleKey: 'Google API key',
    slackToken: 'Slack token',
    stripeKey: 'Stripe key',
    npmToken: 'npm token',
    genericSecret: 'Password or secret in code'
  },
  line: (line) => `line ${line}`,
  warnTitle: 'Possible secrets in this commit',
  blockTitle: 'Commit blocked: sensitive files',
  warnLead:
    'These files usually hold passwords, keys or tokens. Once pushed, anyone with access to the repository can see them, and removing them from history is hard.',
  blockLead: 'The security check is set to block. Take these files out of the commit to continue.',
  contentTip: 'Token inside the code: delete it and read the value from an environment variable.',
  unstage: 'Take out of commit',
  ignore: 'Add to .gitignore',
  ignorePreview: 'Goes into .gitignore:',
  codeOnlyUnstaged: (files) =>
    `${files}: only taken out of the commit. It is code, and adding it to .gitignore would hide the file from Git.`,
  commitAnyway: 'Commit anyway',
  settingsLink: 'Security settings',
  aiCardLead: 'The assistant tried to commit, but these files look like they hold passwords, keys or tokens.',
  doneUnstaged: 'Files taken out of the commit. Ask the assistant to commit again.',
  doneIgnored: 'Files added to .gitignore and taken out of the commit. Ask the assistant to commit again.',
  more: (count) => `and ${count} more`,
  aiWarning: (list) => `Possible sensitive files in this commit: ${list}. Review before approving.`,
  scanPartial: 'Partial check: some content was not read (file, size or commit limit).',
  aiBlocked: (list) =>
    `Commit blocked by the security check (Settings › Security): ${list}. Suggest taking these files out of the commit — ignore_files for files like .env — or removing the secret from the code. Never repeat a secret's value.`
}

const es: M = {
  kinds: {
    envFile: 'Archivo de entorno (.env)',
    privateKeyFile: 'Archivo de clave privada',
    sshKey: 'Clave SSH privada',
    keystore: 'Almacén de certificados',
    credentialsFile: 'Archivo de credenciales',
    privateKey: 'Clave privada',
    githubToken: 'Token de GitHub',
    gitlabToken: 'Token de GitLab',
    awsKey: 'Clave de acceso de AWS',
    openaiKey: 'Clave de API de OpenAI',
    anthropicKey: 'Clave de API de Anthropic',
    googleKey: 'Clave de API de Google',
    slackToken: 'Token de Slack',
    stripeKey: 'Clave de Stripe',
    npmToken: 'Token de npm',
    genericSecret: 'Contraseña o secreto en el código'
  },
  line: (line) => `línea ${line}`,
  warnTitle: 'Posibles secretos en este commit',
  blockTitle: 'Commit bloqueado: archivos sensibles',
  warnLead:
    'Estos archivos suelen guardar contraseñas, claves o tokens. Tras el push, cualquiera con acceso al repositorio puede verlos, y quitarlos del historial es difícil.',
  blockLead: 'La verificación de seguridad está configurada para bloquear. Saca estos archivos del commit para continuar.',
  contentTip: 'Token dentro del código: bórralo y lee el valor de una variable de entorno.',
  unstage: 'Sacar del commit',
  ignore: 'Añadir al .gitignore',
  ignorePreview: 'Entra en el .gitignore:',
  codeOnlyUnstaged: (files) =>
    `${files}: solo sale del commit. Es código, y añadirlo al .gitignore ocultaría el archivo de Git.`,
  commitAnyway: 'Hacer commit igualmente',
  settingsLink: 'Configuración de seguridad',
  aiCardLead: 'El asistente intentó hacer el commit, pero estos archivos parecen guardar contraseñas, claves o tokens.',
  doneUnstaged: 'Archivos sacados del commit. Pide el commit de nuevo al asistente.',
  doneIgnored: 'Archivos añadidos al .gitignore y sacados del commit. Pide el commit de nuevo al asistente.',
  more: (count) => `y ${count} más`,
  aiWarning: (list) => `Posibles archivos sensibles en este commit: ${list}. Revisa antes de aprobar.`,
  scanPartial: 'Verificación parcial: parte del contenido no se leyó (límite de archivos, de tamaño o de commits).',
  aiBlocked: (list) =>
    `Commit bloqueado por la verificación de seguridad (Configuración › Seguridad): ${list}. Sugiere sacar esos archivos del commit — ignore_files para archivos como .env — o quitar el secreto del código. Nunca repitas el valor de un secreto.`
}

const zhCN: M = {
  kinds: {
    envFile: '环境变量文件（.env）',
    privateKeyFile: '私钥文件',
    sshKey: 'SSH 私钥',
    keystore: '证书存储区',
    credentialsFile: '凭据文件',
    privateKey: '私钥',
    githubToken: 'GitHub 令牌',
    gitlabToken: 'GitLab 令牌',
    awsKey: 'AWS 访问密钥',
    openaiKey: 'OpenAI API 密钥',
    anthropicKey: 'Anthropic API 密钥',
    googleKey: 'Google API 密钥',
    slackToken: 'Slack 令牌',
    stripeKey: 'Stripe 密钥',
    npmToken: 'npm 令牌',
    genericSecret: '代码中的密码或密钥'
  },
  line: (line) => `第 ${line} 行`,
  warnTitle: '本次提交可能包含敏感信息',
  blockTitle: '已阻止提交敏感文件',
  warnLead:
    '这些文件通常包含密码、密钥或令牌。推送后，所有能访问仓库的人都能看到这些信息，而且很难从历史记录中彻底清除。',
  blockLead: '安全检查已设为阻止提交。请从本次提交中移除这些文件再继续。',
  contentTip: '代码中含有令牌。请删除令牌，改为从环境变量中读取。',
  unstage: '取消暂存',
  ignore: '添加到 .gitignore',
  ignorePreview: '将写入 .gitignore 的内容：',
  codeOnlyUnstaged: (files) =>
    `${files}：仅取消暂存。这些是代码文件，加入 .gitignore 会导致 Git 忽略它们。`,
  commitAnyway: '仍然提交',
  settingsLink: '安全设置',
  aiCardLead: '助手尝试提交更改，但以下文件可能包含密码、密钥或令牌。',
  doneUnstaged: '已取消暂存这些文件。请让助手重新提交。',
  doneIgnored: '已将这些文件添加到 .gitignore 并取消暂存。请让助手重新提交。',
  more: (count) => `另有 ${count} 项`,
  aiWarning: (list) => `本次提交可能包含敏感文件：${list}。请核查后再批准。`,
  scanPartial: '仅完成部分检查。受文件、大小或提交上限影响，部分内容未读取。',
  aiBlocked: (list) =>
    `安全检查（设置 › 安全）已阻止提交：${list}。请建议用户从本次提交中移除这些文件（对 .env 等文件使用 ignore_files），或删除代码中的敏感信息。切勿复述敏感信息的具体值。`
}

export { ptBR, en, es, zhCN }
export default { 'pt-BR': ptBR, en, es, 'zh-CN': zhCN }
