const ptBR = {
  title: 'Configurações',
  backToStart: 'Voltar à tela inicial',
  tabs: {
    label: 'Seções das configurações',
    groupWorkspace: 'Workspace e Git',
    groupAi: 'IA e Assistente',
    groupApp: 'Aplicativo',
    general: 'Geral',
    generalHint: 'Integrações, commit e repositórios',
    ai: 'Assistente IA',
    aiHint: 'Provedor, chave e modelo',
    appearance: 'Aparência',
    appearanceHint: 'Tema e idioma',
    security: 'Segurança',
    securityHint: 'Proteção de arquivos sensíveis',
    identity: 'Identidade',
    identityHint: 'Projeto atual e identidade global',
    aiRules: 'Ações da IA',
    aiRulesHint: 'Branches protegidas e registro',
    diagnostics: 'Diagnóstico',
    diagnosticsHint: 'Verificação do ambiente Git e IA',
    gitin: 'Gitin',
    gitinHint: 'Visual e cores do assistente'
  },
  github: {
    signOut: 'Sair',
    account: 'Conta do GitHub',
    checkingSession: 'Verificando sessão…',
    signInHint: 'Entre para listar e gerenciar Pull Requests dos seus repositórios.',
    signIn: 'Entrar com GitHub',
    revokeHintBefore:
      'O token foi apagado desta máquina. A autorização do Gitloom continua ativa na sua conta do GitHub — para removê-la de vez, ',
    revokeHintLink: 'revogue o acesso do aplicativo no GitHub',
    revokeHintAfter: '.'
  },
  commit: {
    heading: 'Comportamento do commit',
    preferencesHeading: 'Mensagem e modelo de commit',
    autoPush: 'Enviar (push) automaticamente após o commit',
    autoPushHint: 'Ao commitar, envia as alterações para o remoto em seguida, sem precisar clicar em "Enviar origin" separadamente.',
    coAuthor: 'Crédito ao projeto original OpenGitDesktop',
    coAuthorHint:
      'Quando ativado, cada commit feito pelo Gitloom inclui o projeto original OpenGitDesktop como coautor no histórico do repositório.',
    coAuthorPreview: 'Linha adicionada à mensagem:'
  },
  clone: {
    heading: 'Clonar',
    organizeByOwner: 'Organizar por conta',
    organizeByOwnerHint:
      'Ao clonar, cria uma pasta para cada conta dentro da pasta escolhida: pasta › conta › repositório.'
  },
  reorganize: {
    rowLabel: 'Reorganizar repositórios',
    rowHint: 'Move os repositórios que já estão no computador para pasta › conta › repositório. Mostra o que vai mudar antes de mover.',
    open: 'Reorganizar…',
    title: 'Reorganizar repositórios',
    lead: 'Cada repositório vai para a pasta da conta dona do remoto origin. O nome da pasta dele não muda.',
    folder: 'Pasta principal',
    noFolder: 'Nenhuma pasta escolhida',
    chooseFolder: 'Escolher pasta…',
    scanning: 'Procurando repositórios…',
    rootIsRepository: 'Esta pasta é um repositório. Escolha a pasta que contém os seus repositórios.',
    summary: (moves: number, organized: number) => {
      const toMove = moves === 0 ? 'Nada para mover' : moves === 1 ? '1 repositório será movido' : `${moves} repositórios serão movidos`
      if (organized === 0) return `${toMove}.`
      return `${toMove} · ${organized === 1 ? '1 já organizado' : `${organized} já organizados`}.`
    },
    skippedHeading: (n: number) => (n === 1 ? '1 não será movido' : `${n} não serão movidos`),
    reason: {
      noRemote: 'Sem remoto origin',
      unknownOwner: 'Não deu para identificar a conta pelo remoto',
      targetExists: 'Já existe uma pasta com esse nome no destino',
      ownerFolderIsRepo: 'A pasta da conta é outro repositório',
      hasWorktrees: 'Tem worktrees ligadas, que parariam de funcionar'
    },
    safetyNote:
      'Commits, branches e arquivos não são alterados, só a pasta muda. Feche editores e terminais abertos nessas pastas. Atalhos e scripts de fora do app que usem o caminho antigo precisarão ser atualizados.',
    move: (n: number) => (n === 1 ? 'Mover 1 repositório' : `Mover ${n} repositórios`),
    moving: 'Movendo…',
    waitingForRepo: (repo: string) => `A pasta da conta é o repositório ${repo}, que não pôde ser movido`,
    movingName: (name: string) => `Movendo ${name}…`,
    checkingName: (name: string) => `Verificando ${name}…`,
    suspectHeading: (n: number) => (n === 1 ? '1 com problema na verificação' : `${n} com problema na verificação`),
    suspectNote: (problem: string) => `Movido, mas ${problem}`,
    checkProblem: {
      leftBehind: 'a pasta antiga ainda tem um repositório',
      notRepository: 'o Git não reconhece o repositório na pasta nova',
      headChanged: 'o commit atual (HEAD) mudou',
      remoteChanged: 'o remoto origin mudou',
      statusFails: 'o git status falha na pasta nova'
    },
    progress: (done: number, total: number) => `${done} de ${total}`,
    movedSummary: (n: number) => (n === 0 ? 'Nenhum repositório movido' : n === 1 ? '1 repositório movido' : `${n} repositórios movidos`),
    failedHeading: (n: number) => (n === 1 ? '1 não pôde ser movido' : `${n} não puderam ser movidos`),
    recentError: (detail: string) => `As pastas foram movidas, mas não consegui atualizar a lista de recentes: ${detail}`,
    failure: {
      inUse: 'Pasta em uso. Feche editores e terminais abertos nela e reorganize de novo',
      targetExists: 'Já existe uma pasta com esse nome no destino',
      ownerFolderIsRepo: 'A pasta da conta é outro repositório',
      planChanged: 'A pasta mudou depois da prévia',
      stranded: 'Não consegui concluir nem desfazer. O repositório está intacto, nesta pasta oculta; mova-o manualmente',
      other: 'Não foi possível mover'
    }
  },
  ai: {
    heading: 'IA',
    hint: 'Provedor, chave e modelo do assistente supervisionado.'
  },
  gitin: {
    previewDark: 'No tema escuro',
    previewLight: 'No tema claro',
    look: 'Aparência',
    lookAria: 'Aparência do Gitin',
    glass: 'Vidro escuro',
    pearl: 'Perolado',
    white: 'Branco',
    color: 'Cor dos olhos',
    colorAria: 'Cor dos olhos do Gitin',
    colorHint: 'A luz dos olhos e o brilho em volta dele. Quando precisa da sua atenção ou algo dá errado, ele muda de cor sozinho.',
    colors: { default: 'Azul do app', cyan: 'Ciano', green: 'Verde', violet: 'Violeta', pink: 'Rosa', orange: 'Laranja' },
    custom: 'Outra cor',
    bodyColor: 'Cor do corpo',
    bodyColorAria: 'Cor do corpo do Gitin',
    bodyColorHint: 'Tons claros deixam os olhos em destaque.',
    bodyColors: { default: 'Da aparência', mint: 'Menta', sky: 'Céu', lavender: 'Lavanda', peach: 'Pêssego', graphite: 'Grafite' }
  },
  appearance: {
    heading: 'Aparência',
    theme: 'Tema',
    themeHint: 'Sistema segue o SO; contraste alto do sistema ativa as variantes HC automaticamente.',
    themeSystem: 'Sistema',
    themeDark: 'Escuro',
    themeLight: 'Claro',
    language: 'Idioma',
    languageHint: 'Sistema segue o idioma do SO. Vale para a interface, as mensagens e as respostas da IA.',
    languageSystem: 'Sistema'
  },
  security: {
    heading: 'Verificação antes do commit',
    check: 'Verificar arquivos sensíveis',
    checkHint:
      'Antes de cada commit, procura arquivos .env, chaves privadas e tokens no que vai entrar nele. Vale para a tela de Alterações e para o Assistente IA, e roda só no seu computador. Ligada, também tira esses conteúdos de tudo o que é enviado à IA.',
    modeHeading: 'Ao encontrar algo',
    modeAria: 'O que fazer ao encontrar arquivos sensíveis',
    warn: 'Avisar',
    warnHint: 'Mostra o que encontrou e você decide se commita mesmo assim.',
    block: 'Bloquear',
    blockHint: 'Não deixa commitar enquanto os arquivos estiverem no commit.',
    offHint: 'Ligue a verificação para escolher.',
    coverageHeading: 'O que é verificado',
    byName: 'Pelo nome do arquivo',
    byContent: 'Pelo conteúdo das linhas adicionadas',
    exempt: 'Modelos como .env.example e chaves públicas (.pub) não contam. Um arquivo que está sendo apagado também não.'
  },
  identity: {
    globalHeading: 'Identidade global padrão',
    globalHint: 'Usada como padrão por projetos sem configuração própria e sem regra de pasta (salva em ~/.gitconfig). Alterá-la não sobrescreve projetos configurados individualmente.',
    name: 'Nome',
    email: 'E-mail',
    namePlaceholder: 'Como você aparece nos commits',
    emailPlaceholder: 'voce@exemplo.com',
    save: 'Salvar',
    saving: 'Salvando…',
    saved: 'Salvo',
    repoHeading: 'Este projeto',
    precedenceLabel: 'Prioridade',
    precedenceChain: ['Este projeto (.git/config)', 'Regra de pasta (includeIf)', 'Global padrão (~/.gitconfig)'],
    repoHint: 'Configuração de maior prioridade, válida apenas para este repositório (salva em .git/config).',
    repoModeInherit: 'Seguir global / regra',
    repoModeLocal: 'Personalizar neste projeto',
    repoInheritNote: 'Este projeto herda automaticamente a regra de pasta correspondente ou a identidade global padrão abaixo.',
    repoPartialOverride: 'Apenas parte da identidade está definida em .git/config; salve para gravar nome e e-mail completos neste projeto.',
    repoQuickFill: 'Preencher de uma regra',
    commitsAs: 'Commits neste projeto saem como',
    notConfigured: 'Sem nome ou e-mail: o Git vai recusar o commit.',
    sourceLocal: 'Configuração deste projeto (.git/config)',
    sourceProfile: (name: string) => `Regra de ${name}`,
    sourceGlobal: 'Herdado da identidade global',
    sourceOther: 'Configuração do sistema',
    remoteOwner: (owner: string) => `Remoto de ${owner}`,
    mismatch: (account: string, email: string) => `Este repositório é de ${account}, mas o perfil dessa conta usa ${email}.`,
    applyProfileHere: (account: string) => `Usar o perfil de ${account} aqui`,
    profilesHeading: 'Troca automática por pasta / conta',
    profilesHint:
      'Para quem mantém vários projetos pessoais e de trabalho: associe uma pasta a uma identidade para aplicá-la automaticamente a todos os repositórios dentro dela (Git includeIf). Informar a conta também ativa avisos quando um remoto usar outro e-mail.',
    noProfiles: 'Nenhuma regra criada. Você pode configurar cada projeto acima ou criar regras automáticas por pasta aqui.',
    addProfile: 'Adicionar regra',
    editProfile: 'Editar',
    removeProfile: 'Remover',
    account: 'Conta',
    accountPlaceholder: 'Dono do remoto, como aparece no GitHub',
    folder: 'Pasta',
    noFolder: 'Sem pasta',
    chooseFolder: 'Escolher pasta…',
    clearFolder: 'Tirar a pasta',
    cancel: 'Cancelar',
    saveProfile: 'Salvar perfil',
    githubSuggestions: 'Da sua conta do GitHub',
    noreply: 'privado',
    noreplyHint: 'O GitHub liga o commit à sua conta sem mostrar o seu e-mail.',
    invalidEmail: 'E-mail inválido.',
    invalidName: 'Escreva um nome.',
    needsAccountOrFolder: 'Informe a conta, a pasta ou as duas.',
    folderSuggested: 'Sugerida pela organização por conta',
    applyNote: 'Ao salvar, o app só mexe nas linhas includeIf que ele mesmo criou no seu ~/.gitconfig.',
    profileCount: (n: number) => (n === 1 ? '1 perfil' : `${n} perfis`),
    saveError: (detail: string) => `Não consegui salvar: ${detail}`
  },
  aiRules: {
    protectedHeading: 'Branches protegidas',
    protectedHint:
      'O assistente não pode commitar, enviar, fazer merge nem reescrever commits nessas branches, nem com a sua aprovação: ele precisa criar outra branch antes. Use * no fim para um prefixo, como release/*.',
    branchPlaceholder: 'Nome da branch',
    add: 'Adicionar',
    remove: (branch: string) => `Remover ${branch}`,
    suggestions: 'Sugestões',
    noneProtected: 'Nenhuma branch protegida.',
    confirmHeading: 'Aprovação',
    confirmDanger: 'Confirmar ações irreversíveis com dois cliques',
    confirmDangerHint:
      'Push, merge, apagar branches e as outras ações marcadas como irreversíveis pedem um segundo clique no cartão de aprovação.',
    logHeading: 'Registro de ações',
    logHint: 'O que o assistente propôs para mudar algo e o que você decidiu. Fica só neste computador.',
    onlyThisRepo: 'Só este repositório',
    clear: 'Limpar registro',
    clearConfirm: 'Clique de novo para apagar',
    empty: 'Nenhuma ação registrada ainda. Quando o assistente propuser uma mudança, ela aparece aqui.',
    emptyFiltered: 'Nenhuma ação registrada neste repositório.',
    completed: 'Aprovada e concluída',
    failed: 'Aprovada, mas falhou',
    rejected: 'Recusada',
    blocked: 'Bloqueada por uma regra',
    irreversible: 'irreversível',
    loadError: 'Não consegui ler o registro.'
  },
  diagnostics: {
    hint: 'Confere o Git, a sua configuração e as integrações. Nada muda sem você clicar em Corrigir.',
    rerun: 'Verificar de novo',
    running: 'Verificando…',
    allGood: 'Tudo certo',
    issues: (n: number) => (n === 1 ? '1 ponto para olhar' : `${n} pontos para olhar`),
    checkedAt: (when: string) => `Verificado ${when}`,
    fix: 'Corrigir',
    fixing: 'Corrigindo…',
    willRun: 'Vai rodar',
    openIdentity: 'Abrir Identidade',
    openAccount: 'Entrar no GitHub',
    openAi: 'Configurar a IA',
    testAi: 'Testar conexão',
    testingAi: 'Testando…',
    failed: (detail: string) => `Não consegui verificar: ${detail}`,
    statusLabel: { ok: 'OK', warn: 'Atenção', error: 'Problema', info: 'Informação' },
    checks: {
      git: {
        title: 'Git',
        ok: 'Instalado e numa versão recente.',
        outdated: 'Versão antiga. Atualize para a 2.36 ou mais nova: algumas telas usam recursos dela.',
        notFound: 'Não encontrei o Git no PATH. Instale-o e reabra o app.'
      },
      identity: {
        title: 'Nome e e-mail dos commits',
        ok: 'Configurados na identidade global.',
        missingName: 'Falta o nome na identidade global.',
        missingEmail: 'Falta o e-mail na identidade global.',
        missingBoth: 'Sem nome e e-mail globais: repositórios sem perfil não conseguem commitar.'
      },
      safeDirectory: {
        title: 'Permissão da pasta do repositório',
        ok: 'O Git aceita trabalhar nesta pasta.',
        dubiousOwnership: 'A pasta pertence a outro usuário do sistema e o Git se recusa a usá-la até ela ser marcada como confiável.'
      },
      longPaths: {
        title: 'Caminhos longos',
        ok: 'Ativado: arquivos com caminho acima de 260 caracteres funcionam.',
        disabled: 'Desativado: no Windows, arquivos com caminho acima de 260 caracteres falham no clone e no checkout.'
      },
      lfs: {
        title: 'Git LFS',
        ok: 'Instalado.',
        usedButMissing: 'Este repositório usa Git LFS, mas ele não está instalado: os arquivos grandes ficam só como ponteiros.',
        notInstalled: 'Não instalado. Só faz falta em repositórios que guardam arquivos grandes com LFS.'
      },
      ssh: {
        title: 'Cliente SSH',
        ok: 'Instalado. O remoto deste repositório usa SSH.',
        notFound: 'O remoto deste repositório usa SSH, mas não encontrei o comando ssh.'
      },
      credentialHelper: {
        title: 'Gerenciador de credenciais',
        ok: 'Configurado para os remotos fora do GitHub.',
        notConfigured: 'Não configurado. No GitHub o app usa o próprio login; outros servidores vão pedir usuário e senha.'
      },
      github: {
        title: 'Conta do GitHub',
        ok: 'Conectada.',
        notSignedIn: 'Não conectada. Pull requests, colaboradores e mensagens precisam do login.',
        tokenInvalid: 'O GitHub recusou o login salvo. Entre de novo.',
        missingRepoScope: 'O login não tem a permissão repo: repositórios privados não vão aparecer.',
        unreachable: 'Não consegui falar com o GitHub agora. Confira a internet.'
      },
      ai: {
        title: 'Assistente IA',
        notConfigured: 'Nenhum provedor configurado. O app funciona sem a IA.',
        configured: (provider: string, model: string) => `${provider} · ${model}. Teste para ver se o provedor responde.`,
        ok: (provider: string, model: string) => `${provider} · ${model} respondeu.`,
        failed: (detail: string) => `O provedor não respondeu: ${detail}`
      }
    }
  },
  app: {
    heading: 'Aplicativo',
    about: 'Sobre o Gitloom',
    aboutHint: 'Nome, versão e data da build.'
  },
  connectedTo: (host: string) => `Conectado a ${host}`,
  themeAria: 'Tema da interface',
  languageAria: 'Idioma da interface',
  followsSystem: 'Segue o sistema operacional'
}

type M = typeof ptBR

const en: M = {
  title: 'Settings',
  backToStart: 'Back to the start screen',
  tabs: {
    label: 'Settings sections',
    groupWorkspace: 'Workspace & Git',
    groupAi: 'AI & Assistant',
    groupApp: 'Application',
    general: 'General',
    generalHint: 'Integrations, commits & repos',
    ai: 'AI assistant',
    aiHint: 'Providers, keys & models',
    appearance: 'Appearance',
    appearanceHint: 'Theme & language',
    security: 'Security',
    securityHint: 'Sensitive file guard',
    identity: 'Commit identity',
    identityHint: 'Per-project & global author',
    aiRules: 'AI guardrails',
    aiRulesHint: 'Protected branches & log',
    diagnostics: 'Diagnostics',
    diagnosticsHint: 'Git & AI environment checks',
    gitin: 'Gitin',
    gitinHint: 'Assistant look & colors'
  },
  github: {
    signOut: 'Sign out',
    account: 'GitHub account',
    checkingSession: 'Checking session…',
    signInHint: 'Sign in to list and manage Pull Requests for your repositories.',
    signIn: 'Sign in with GitHub',
    revokeHintBefore:
      'The token was deleted from this machine. Gitloom’s authorization is still active on your GitHub account — to remove it for good, ',
    revokeHintLink: 'revoke the app’s access on GitHub',
    revokeHintAfter: '.'
  },
  commit: {
    heading: 'Commit behavior',
    preferencesHeading: 'Commit message & template',
    autoPush: 'Push automatically after committing',
    autoPushHint: 'After committing, pushes the changes to the remote right away, without clicking "Push origin" separately.',
    coAuthor: 'Credit the original OpenGitDesktop project',
    coAuthorHint:
      'When enabled, each commit made through Gitloom credits the original OpenGitDesktop project as a co-author in the repository history.',
    coAuthorPreview: 'Line added to the message:'
  },
  clone: {
    heading: 'Clone',
    organizeByOwner: 'Organize by account',
    organizeByOwnerHint:
      'When cloning, creates one folder per account inside the chosen folder: folder › account › repository.'
  },
  reorganize: {
    rowLabel: 'Reorganize repositories',
    rowHint: 'Moves the repositories already on this computer to folder › account › repository. Shows what will change before moving.',
    open: 'Reorganize…',
    title: 'Reorganize repositories',
    lead: 'Each repository goes to the folder of the account that owns its origin remote. Its own folder name stays the same.',
    folder: 'Main folder',
    noFolder: 'No folder chosen',
    chooseFolder: 'Choose folder…',
    scanning: 'Looking for repositories…',
    rootIsRepository: 'This folder is a repository. Choose the folder that contains your repositories.',
    summary: (moves, organized) => {
      const toMove = moves === 0 ? 'Nothing to move' : moves === 1 ? '1 repository will be moved' : `${moves} repositories will be moved`
      return organized === 0 ? `${toMove}.` : `${toMove} · ${organized} already organized.`
    },
    skippedHeading: (n) => (n === 1 ? '1 will not be moved' : `${n} will not be moved`),
    reason: {
      noRemote: 'No origin remote',
      unknownOwner: 'Could not tell the account from the remote',
      targetExists: 'A folder with this name already exists at the destination',
      ownerFolderIsRepo: 'The account folder is another repository',
      hasWorktrees: 'Has linked worktrees, which would stop working'
    },
    safetyNote:
      'Commits, branches and files are not changed; only the folder does. Close editors and terminals open in these folders. Shortcuts and scripts outside the app that use the old path will need updating.',
    move: (n) => (n === 1 ? 'Move 1 repository' : `Move ${n} repositories`),
    moving: 'Moving…',
    waitingForRepo: (repo) => `The account folder is the repository ${repo}, which could not be moved`,
    movingName: (name) => `Moving ${name}…`,
    checkingName: (name) => `Checking ${name}…`,
    suspectHeading: (n) => (n === 1 ? '1 failed the check' : `${n} failed the check`),
    suspectNote: (problem) => `Moved, but ${problem}`,
    checkProblem: {
      leftBehind: 'the old folder still holds a repository',
      notRepository: "Git doesn't recognize the repository in the new folder",
      headChanged: 'the current commit (HEAD) changed',
      remoteChanged: 'the origin remote changed',
      statusFails: 'git status fails in the new folder'
    },
    progress: (done, total) => `${done} of ${total}`,
    movedSummary: (n) => (n === 0 ? 'No repository moved' : n === 1 ? '1 repository moved' : `${n} repositories moved`),
    failedHeading: (n) => (n === 1 ? '1 could not be moved' : `${n} could not be moved`),
    recentError: (detail) => `The folders were moved, but the list of recents could not be updated: ${detail}`,
    failure: {
      inUse: 'Folder in use. Close editors and terminals open in it and reorganize again',
      targetExists: 'A folder with this name already exists at the destination',
      ownerFolderIsRepo: 'The account folder is another repository',
      planChanged: 'The folder changed after the preview',
      stranded: 'Could not finish or undo the move. The repository is intact, in this hidden folder; move it manually',
      other: 'Could not move'
    }
  },
  ai: {
    heading: 'AI',
    hint: 'Provider, key and model of the supervised assistant.'
  },
  gitin: {
    previewDark: 'On the dark theme',
    previewLight: 'On the light theme',
    look: 'Look',
    lookAria: "Gitin's look",
    glass: 'Dark glass',
    pearl: 'Pearl',
    white: 'White',
    color: 'Eye color',
    colorAria: "Gitin's eye color",
    colorHint: 'The light of its eyes and the glow around it. When it needs your attention or something goes wrong, it changes color on its own.',
    colors: { default: 'App blue', cyan: 'Cyan', green: 'Green', violet: 'Violet', pink: 'Pink', orange: 'Orange' },
    custom: 'Another color',
    bodyColor: 'Body color',
    bodyColorAria: "Gitin's body color",
    bodyColorHint: 'Light shades keep the eyes standing out.',
    bodyColors: { default: "The look's own", mint: 'Mint', sky: 'Sky', lavender: 'Lavender', peach: 'Peach', graphite: 'Graphite' }
  },
  appearance: {
    heading: 'Appearance',
    theme: 'Theme',
    themeHint: 'System follows the OS; the system high-contrast setting enables the HC variants automatically.',
    themeSystem: 'System',
    themeDark: 'Dark',
    themeLight: 'Light',
    language: 'Language',
    languageHint: 'System follows the OS language. Applies to the interface, messages and AI replies.',
    languageSystem: 'System'
  },
  security: {
    heading: 'Pre-commit check',
    check: 'Check for sensitive files',
    checkHint:
      'Before each commit, looks for .env files, private keys and tokens in what is about to go in. Applies to the Changes view and the AI assistant, and runs only on your computer. While on, it also keeps that content out of everything sent to the AI.',
    modeHeading: 'When something is found',
    modeAria: 'What to do when sensitive files are found',
    warn: 'Warn',
    warnHint: 'Shows what was found and lets you decide whether to commit anyway.',
    block: 'Block',
    blockHint: 'Refuses to commit while those files are in the commit.',
    offHint: 'Turn the check on to choose.',
    coverageHeading: 'What is checked',
    byName: 'By file name',
    byContent: 'By the content of added lines',
    exempt: 'Templates like .env.example and public keys (.pub) do not count. Neither does a file being deleted.'
  },
  identity: {
    globalHeading: 'Global default identity',
    globalHint: 'Fallback used by projects without a project-specific setting or matching folder rule (stored in ~/.gitconfig). Changing it never overrides projects that have their own setting.',
    name: 'Name',
    email: 'E-mail',
    namePlaceholder: 'How you appear on commits',
    emailPlaceholder: 'you@example.com',
    save: 'Save',
    saving: 'Saving…',
    saved: 'Saved',
    repoHeading: 'This project',
    precedenceLabel: 'Precedence',
    precedenceChain: ['This project (.git/config)', 'Folder rule (includeIf)', 'Global default (~/.gitconfig)'],
    repoHint: 'Highest priority — applies only to this repository (stored in .git/config).',
    repoModeInherit: 'Follow global / rule',
    repoModeLocal: 'Custom for this project',
    repoInheritNote: 'This project automatically inherits any matching folder rule or the global default identity below.',
    repoPartialOverride: 'Only part of the identity is set in .git/config; save to write both name and e-mail cleanly to this project.',
    repoQuickFill: 'Quick-fill from rule',
    commitsAs: 'Commits in this project use',
    notConfigured: 'No name or e-mail: Git will refuse the commit.',
    sourceLocal: 'Project override (.git/config)',
    sourceProfile: (name) => `${name} rule`,
    sourceGlobal: 'Inherited from global default',
    sourceOther: 'System setting',
    remoteOwner: (owner) => `Remote owned by ${owner}`,
    mismatch: (account, email) => `This repository belongs to ${account}, but that account’s profile uses ${email}.`,
    applyProfileHere: (account) => `Use the ${account} profile here`,
    profilesHeading: 'Auto-switch by folder / account',
    profilesHint:
      'Ideal when separating work and personal repos into different folders: bind a folder so every repo inside automatically uses that identity (Git includeIf). Adding an account name also warns before committing with another e-mail.',
    noProfiles: 'No auto-switch rules yet. You can override individual projects above or add folder-based rules here.',
    addProfile: 'Add rule',
    editProfile: 'Edit',
    removeProfile: 'Remove',
    account: 'Account',
    accountPlaceholder: 'Remote owner, as shown on GitHub',
    folder: 'Folder',
    noFolder: 'No folder',
    chooseFolder: 'Choose folder…',
    clearFolder: 'Remove folder',
    cancel: 'Cancel',
    saveProfile: 'Save profile',
    githubSuggestions: 'From your GitHub account',
    noreply: 'private',
    noreplyHint: 'GitHub links the commit to your account without showing your e-mail.',
    invalidEmail: 'Invalid e-mail.',
    invalidName: 'Enter a name.',
    needsAccountOrFolder: 'Enter the account, the folder or both.',
    folderSuggested: 'Suggested by organize by account',
    applyNote: 'When saving, the app only touches the includeIf lines it created itself in your ~/.gitconfig.',
    profileCount: (n) => (n === 1 ? '1 profile' : `${n} profiles`),
    saveError: (detail) => `Could not save: ${detail}`
  },
  aiRules: {
    protectedHeading: 'Protected branches',
    protectedHint:
      'The assistant cannot commit, push, merge into or rewrite commits on these branches, even with your approval: it has to create another branch first. End with * for a prefix, such as release/*.',
    branchPlaceholder: 'Branch name',
    add: 'Add',
    remove: (branch) => `Remove ${branch}`,
    suggestions: 'Suggestions',
    noneProtected: 'No protected branches.',
    confirmHeading: 'Approval',
    confirmDanger: 'Confirm irreversible actions with two clicks',
    confirmDangerHint: 'Push, merge, deleting branches and the other actions marked irreversible need a second click on the approval card.',
    logHeading: 'Action log',
    logHint: 'What the assistant proposed to change and what you decided. Stays on this computer.',
    onlyThisRepo: 'This repository only',
    clear: 'Clear log',
    clearConfirm: 'Click again to delete',
    empty: 'No actions logged yet. When the assistant proposes a change, it shows up here.',
    emptyFiltered: 'No actions logged for this repository.',
    completed: 'Approved and done',
    failed: 'Approved, but failed',
    rejected: 'Rejected',
    blocked: 'Blocked by a rule',
    irreversible: 'irreversible',
    loadError: 'Could not read the log.'
  },
  diagnostics: {
    hint: 'Checks Git, your configuration and the integrations. Nothing changes until you click Fix.',
    rerun: 'Check again',
    running: 'Checking…',
    allGood: 'All good',
    issues: (n) => (n === 1 ? '1 thing to look at' : `${n} things to look at`),
    checkedAt: (when) => `Checked ${when}`,
    fix: 'Fix',
    fixing: 'Fixing…',
    willRun: 'Will run',
    openIdentity: 'Open Identity',
    openAccount: 'Sign in to GitHub',
    openAi: 'Set up the AI',
    testAi: 'Test connection',
    testingAi: 'Testing…',
    failed: (detail) => `Could not run the checks: ${detail}`,
    statusLabel: { ok: 'OK', warn: 'Attention', error: 'Problem', info: 'Info' },
    checks: {
      git: {
        title: 'Git',
        ok: 'Installed and recent.',
        outdated: 'Old version. Update to 2.36 or newer: some screens rely on it.',
        notFound: 'Git was not found on the PATH. Install it and reopen the app.'
      },
      identity: {
        title: 'Name and e-mail on commits',
        ok: 'Set in the global identity.',
        missingName: 'The global identity has no name.',
        missingEmail: 'The global identity has no e-mail.',
        missingBoth: 'No global name or e-mail: repositories without a profile cannot commit.'
      },
      safeDirectory: {
        title: 'Repository folder permission',
        ok: 'Git agrees to work in this folder.',
        dubiousOwnership: 'The folder belongs to another system user, and Git refuses to use it until it is marked as trusted.'
      },
      longPaths: {
        title: 'Long paths',
        ok: 'On: files with paths over 260 characters work.',
        disabled: 'Off: on Windows, files with paths over 260 characters fail to clone and check out.'
      },
      lfs: {
        title: 'Git LFS',
        ok: 'Installed.',
        usedButMissing: 'This repository uses Git LFS, but it is not installed: large files stay as pointers.',
        notInstalled: 'Not installed. Only needed for repositories that store large files with LFS.'
      },
      ssh: {
        title: 'SSH client',
        ok: 'Installed. This repository’s remote uses SSH.',
        notFound: 'This repository’s remote uses SSH, but the ssh command was not found.'
      },
      credentialHelper: {
        title: 'Credential manager',
        ok: 'Set up for remotes outside GitHub.',
        notConfigured: 'Not set up. For GitHub the app uses its own sign-in; other servers will ask for a username and password.'
      },
      github: {
        title: 'GitHub account',
        ok: 'Connected.',
        notSignedIn: 'Not connected. Pull requests, collaborators and messages need the sign-in.',
        tokenInvalid: 'GitHub rejected the saved sign-in. Sign in again.',
        missingRepoScope: 'The sign-in lacks the repo permission: private repositories will not show up.',
        unreachable: 'Could not reach GitHub right now. Check your connection.'
      },
      ai: {
        title: 'AI assistant',
        notConfigured: 'No provider set up. The app works without the AI.',
        configured: (provider, model) => `${provider} · ${model}. Test it to see if the provider answers.`,
        ok: (provider, model) => `${provider} · ${model} answered.`,
        failed: (detail) => `The provider did not answer: ${detail}`
      }
    }
  },
  app: {
    heading: 'Application',
    about: 'About Gitloom',
    aboutHint: 'Name, version and build date.'
  },
  connectedTo: (host) => `Connected to ${host}`,
  themeAria: 'Interface theme',
  languageAria: 'Interface language',
  followsSystem: 'Follows the operating system'
}

const es: M = {
  title: 'Configuración',
  backToStart: 'Volver a la pantalla inicial',
  tabs: {
    label: 'Secciones de la configuración',
    groupWorkspace: 'Espacio y Git',
    groupAi: 'IA y Asistente',
    groupApp: 'Aplicación',
    general: 'General',
    generalHint: 'Integraciones, commits y repos',
    ai: 'Asistente IA',
    aiHint: 'Proveedor, clave y modelo',
    appearance: 'Apariencia',
    appearanceHint: 'Tema e idioma',
    security: 'Seguridad',
    securityHint: 'Protección de archivos sensibles',
    identity: 'Identidad',
    identityHint: 'Proyecto actual e identidad global',
    aiRules: 'Acciones de la IA',
    aiRulesHint: 'Ramas protegidas y registro',
    diagnostics: 'Diagnóstico',
    diagnosticsHint: 'Comprobación de Git e IA',
    gitin: 'Gitin',
    gitinHint: 'Aspecto y colores del asistente'
  },
  github: {
    signOut: 'Cerrar sesión',
    account: 'Cuenta de GitHub',
    checkingSession: 'Verificando sesión…',
    signInHint: 'Inicia sesión para listar y gestionar los Pull Requests de tus repositorios.',
    signIn: 'Iniciar sesión con GitHub',
    revokeHintBefore:
      'El token se borró de este equipo. La autorización de Gitloom sigue activa en tu cuenta de GitHub — para eliminarla definitivamente, ',
    revokeHintLink: 'revoca el acceso de la aplicación en GitHub',
    revokeHintAfter: '.'
  },
  commit: {
    heading: 'Comportamiento del commit',
    preferencesHeading: 'Mensaje y plantilla de commit',
    autoPush: 'Enviar (push) automáticamente después del commit',
    autoPushHint: 'Al hacer commit, envía los cambios al remoto a continuación, sin tener que pulsar "Enviar origin" por separado.',
    coAuthor: 'Atribución al proyecto original OpenGitDesktop',
    coAuthorHint:
      'Al activar esta opción, cada commit realizado desde Gitloom incluye al proyecto original OpenGitDesktop como coautor en el historial del repositorio.',
    coAuthorPreview: 'Línea añadida al mensaje:'
  },
  clone: {
    heading: 'Clonar',
    organizeByOwner: 'Organizar por cuenta',
    organizeByOwnerHint:
      'Al clonar, crea una carpeta por cuenta dentro de la carpeta elegida: carpeta › cuenta › repositorio.'
  },
  reorganize: {
    rowLabel: 'Reorganizar repositorios',
    rowHint: 'Mueve los repositorios que ya están en el equipo a carpeta › cuenta › repositorio. Muestra qué cambiará antes de mover.',
    open: 'Reorganizar…',
    title: 'Reorganizar repositorios',
    lead: 'Cada repositorio va a la carpeta de la cuenta dueña del remoto origin. El nombre de su carpeta no cambia.',
    folder: 'Carpeta principal',
    noFolder: 'Ninguna carpeta elegida',
    chooseFolder: 'Elegir carpeta…',
    scanning: 'Buscando repositorios…',
    rootIsRepository: 'Esta carpeta es un repositorio. Elige la carpeta que contiene tus repositorios.',
    summary: (moves, organized) => {
      const toMove = moves === 0 ? 'Nada que mover' : moves === 1 ? 'Se moverá 1 repositorio' : `Se moverán ${moves} repositorios`
      if (organized === 0) return `${toMove}.`
      return `${toMove} · ${organized === 1 ? '1 ya organizado' : `${organized} ya organizados`}.`
    },
    skippedHeading: (n) => (n === 1 ? '1 no se moverá' : `${n} no se moverán`),
    reason: {
      noRemote: 'Sin remoto origin',
      unknownOwner: 'No se pudo identificar la cuenta por el remoto',
      targetExists: 'Ya existe una carpeta con ese nombre en el destino',
      ownerFolderIsRepo: 'La carpeta de la cuenta es otro repositorio',
      hasWorktrees: 'Tiene worktrees vinculados, que dejarían de funcionar'
    },
    safetyNote:
      'Los commits, ramas y archivos no se modifican, solo cambia la carpeta. Cierra los editores y terminales abiertos en esas carpetas. Los accesos directos y scripts fuera de la app que usen la ruta antigua deberán actualizarse.',
    move: (n) => (n === 1 ? 'Mover 1 repositorio' : `Mover ${n} repositorios`),
    moving: 'Moviendo…',
    waitingForRepo: (repo) => `La carpeta de la cuenta es el repositorio ${repo}, que no se pudo mover`,
    movingName: (name) => `Moviendo ${name}…`,
    checkingName: (name) => `Verificando ${name}…`,
    suspectHeading: (n) => (n === 1 ? '1 con problemas en la verificación' : `${n} con problemas en la verificación`),
    suspectNote: (problem) => `Movido, pero ${problem}`,
    checkProblem: {
      leftBehind: 'la carpeta antigua todavía tiene un repositorio',
      notRepository: 'Git no reconoce el repositorio en la carpeta nueva',
      headChanged: 'el commit actual (HEAD) cambió',
      remoteChanged: 'el remoto origin cambió',
      statusFails: 'git status falla en la carpeta nueva'
    },
    progress: (done, total) => `${done} de ${total}`,
    movedSummary: (n) => (n === 0 ? 'Ningún repositorio movido' : n === 1 ? '1 repositorio movido' : `${n} repositorios movidos`),
    failedHeading: (n) => (n === 1 ? '1 no se pudo mover' : `${n} no se pudieron mover`),
    recentError: (detail) => `Las carpetas se movieron, pero no se pudo actualizar la lista de recientes: ${detail}`,
    failure: {
      inUse: 'Carpeta en uso. Cierra los editores y terminales abiertos en ella y reorganiza de nuevo',
      targetExists: 'Ya existe una carpeta con ese nombre en el destino',
      ownerFolderIsRepo: 'La carpeta de la cuenta es otro repositorio',
      planChanged: 'La carpeta cambió después de la vista previa',
      stranded: 'No se pudo terminar ni deshacer. El repositorio está intacto, en esta carpeta oculta; muévelo manualmente',
      other: 'No se pudo mover'
    }
  },
  ai: {
    heading: 'IA',
    hint: 'Proveedor, clave y modelo del asistente supervisado.'
  },
  gitin: {
    previewDark: 'En el tema oscuro',
    previewLight: 'En el tema claro',
    look: 'Aspecto',
    lookAria: 'Aspecto de Gitin',
    glass: 'Vidrio oscuro',
    pearl: 'Perlado',
    white: 'Blanco',
    color: 'Color de los ojos',
    colorAria: 'Color de los ojos de Gitin',
    colorHint: 'La luz de sus ojos y el brillo a su alrededor. Cuando necesita tu atención o algo sale mal, cambia de color solo.',
    colors: { default: 'Azul de la app', cyan: 'Cian', green: 'Verde', violet: 'Violeta', pink: 'Rosa', orange: 'Naranja' },
    custom: 'Otro color',
    bodyColor: 'Color del cuerpo',
    bodyColorAria: 'Color del cuerpo de Gitin',
    bodyColorHint: 'Los tonos claros hacen resaltar los ojos.',
    bodyColors: { default: 'El de la apariencia', mint: 'Menta', sky: 'Cielo', lavender: 'Lavanda', peach: 'Durazno', graphite: 'Grafito' }
  },
  appearance: {
    heading: 'Apariencia',
    theme: 'Tema',
    themeHint: 'Sistema sigue al SO; el alto contraste del sistema activa las variantes HC automáticamente.',
    themeSystem: 'Sistema',
    themeDark: 'Oscuro',
    themeLight: 'Claro',
    language: 'Idioma',
    languageHint: 'Sistema sigue el idioma del SO. Se aplica a la interfaz, los mensajes y las respuestas de la IA.',
    languageSystem: 'Sistema'
  },
  security: {
    heading: 'Verificación antes del commit',
    check: 'Verificar archivos sensibles',
    checkHint:
      'Antes de cada commit, busca archivos .env, claves privadas y tokens en lo que va a entrar. Se aplica a la pantalla de Cambios y al Asistente IA, y se ejecuta solo en tu equipo. Activada, también quita ese contenido de todo lo que se envía a la IA.',
    modeHeading: 'Al encontrar algo',
    modeAria: 'Qué hacer al encontrar archivos sensibles',
    warn: 'Avisar',
    warnHint: 'Muestra lo que encontró y tú decides si haces commit igualmente.',
    block: 'Bloquear',
    blockHint: 'No permite el commit mientras esos archivos estén en él.',
    offHint: 'Activa la verificación para elegir.',
    coverageHeading: 'Qué se verifica',
    byName: 'Por el nombre del archivo',
    byContent: 'Por el contenido de las líneas añadidas',
    exempt: 'Las plantillas como .env.example y las claves públicas (.pub) no cuentan. Tampoco un archivo que se está borrando.'
  },
  identity: {
    globalHeading: 'Identidad global predeterminada',
    globalHint: 'Se usa por defecto en proyectos sin configuración propia ni regla de carpeta (guardada en ~/.gitconfig). Cambiarla no sobrescribe los proyectos configurados individualmente.',
    name: 'Nombre',
    email: 'Correo',
    namePlaceholder: 'Cómo apareces en los commits',
    emailPlaceholder: 'tu@ejemplo.com',
    save: 'Guardar',
    saving: 'Guardando…',
    saved: 'Guardado',
    repoHeading: 'Este proyecto',
    precedenceLabel: 'Prioridad',
    precedenceChain: ['Este proyecto (.git/config)', 'Regla de carpeta (includeIf)', 'Global predeterminada (~/.gitconfig)'],
    repoHint: 'Prioridad máxima — se aplica solo a este repositorio (guardada en .git/config).',
    repoModeInherit: 'Seguir global / regla',
    repoModeLocal: 'Personalizar en este proyecto',
    repoInheritNote: 'Este proyecto hereda automáticamente la regla de carpeta correspondiente o la identidad global predeterminada.',
    repoPartialOverride: 'Solo parte de la identidad está definida en .git/config; guarda para escribir nombre y correo completos en este proyecto.',
    repoQuickFill: 'Rellenar desde regla',
    commitsAs: 'Los commits de este proyecto salen como',
    notConfigured: 'Sin nombre o correo: Git va a rechazar el commit.',
    sourceLocal: 'Configuración de este proyecto (.git/config)',
    sourceProfile: (name) => `Regla de ${name}`,
    sourceGlobal: 'Heredado de identidad global',
    sourceOther: 'Configuración del sistema',
    remoteOwner: (owner) => `Remoto de ${owner}`,
    mismatch: (account, email) => `Este repositorio es de ${account}, pero el perfil de esa cuenta usa ${email}.`,
    applyProfileHere: (account) => `Usar el perfil de ${account} aquí`,
    profilesHeading: 'Cambio automático por carpeta / cuenta',
    profilesHint:
      'Ideal si separas repositorios personales y de trabajo en distintas carpetas: vincula una carpeta para aplicar esa identidad automáticamente a todos sus repositorios (Git includeIf). Indicar la cuenta también avisa antes de hacer commit con otro correo.',
    noProfiles: 'Todavía no hay reglas. Puedes configurar cada proyecto arriba o crear reglas automáticas por carpeta aquí.',
    addProfile: 'Añadir regla',
    editProfile: 'Editar',
    removeProfile: 'Quitar',
    account: 'Cuenta',
    accountPlaceholder: 'Dueño del remoto, como aparece en GitHub',
    folder: 'Carpeta',
    noFolder: 'Sin carpeta',
    chooseFolder: 'Elegir carpeta…',
    clearFolder: 'Quitar la carpeta',
    cancel: 'Cancelar',
    saveProfile: 'Guardar perfil',
    githubSuggestions: 'De tu cuenta de GitHub',
    noreply: 'privado',
    noreplyHint: 'GitHub vincula el commit a tu cuenta sin mostrar tu correo.',
    invalidEmail: 'Correo no válido.',
    invalidName: 'Escribe un nombre.',
    needsAccountOrFolder: 'Indica la cuenta, la carpeta o las dos.',
    folderSuggested: 'Sugerida por la organización por cuenta',
    applyNote: 'Al guardar, la app solo toca las líneas includeIf que ella misma creó en tu ~/.gitconfig.',
    profileCount: (n) => (n === 1 ? '1 perfil' : `${n} perfiles`),
    saveError: (detail) => `No pude guardar: ${detail}`
  },
  aiRules: {
    protectedHeading: 'Ramas protegidas',
    protectedHint:
      'El asistente no puede hacer commit, push, merge ni reescribir commits en estas ramas, ni siquiera con tu aprobación: tiene que crear otra rama antes. Termina con * para un prefijo, como release/*.',
    branchPlaceholder: 'Nombre de la rama',
    add: 'Añadir',
    remove: (branch) => `Quitar ${branch}`,
    suggestions: 'Sugerencias',
    noneProtected: 'Ninguna rama protegida.',
    confirmHeading: 'Aprobación',
    confirmDanger: 'Confirmar acciones irreversibles con dos clics',
    confirmDangerHint: 'Push, merge, borrar ramas y las demás acciones marcadas como irreversibles piden un segundo clic en la tarjeta de aprobación.',
    logHeading: 'Registro de acciones',
    logHint: 'Lo que el asistente propuso cambiar y lo que decidiste. Se queda solo en este equipo.',
    onlyThisRepo: 'Solo este repositorio',
    clear: 'Vaciar registro',
    clearConfirm: 'Haz clic de nuevo para borrar',
    empty: 'Todavía no hay acciones registradas. Cuando el asistente proponga un cambio, aparecerá aquí.',
    emptyFiltered: 'No hay acciones registradas en este repositorio.',
    completed: 'Aprobada y completada',
    failed: 'Aprobada, pero falló',
    rejected: 'Rechazada',
    blocked: 'Bloqueada por una regla',
    irreversible: 'irreversible',
    loadError: 'No pude leer el registro.'
  },
  diagnostics: {
    hint: 'Revisa Git, tu configuración y las integraciones. Nada cambia hasta que hagas clic en Corregir.',
    rerun: 'Revisar de nuevo',
    running: 'Revisando…',
    allGood: 'Todo bien',
    issues: (n) => (n === 1 ? '1 punto para revisar' : `${n} puntos para revisar`),
    checkedAt: (when) => `Revisado ${when}`,
    fix: 'Corregir',
    fixing: 'Corrigiendo…',
    willRun: 'Va a ejecutar',
    openIdentity: 'Abrir Identidad',
    openAccount: 'Iniciar sesión en GitHub',
    openAi: 'Configurar la IA',
    testAi: 'Probar conexión',
    testingAi: 'Probando…',
    failed: (detail) => `No pude revisar: ${detail}`,
    statusLabel: { ok: 'OK', warn: 'Atención', error: 'Problema', info: 'Información' },
    checks: {
      git: {
        title: 'Git',
        ok: 'Instalado y en una versión reciente.',
        outdated: 'Versión antigua. Actualiza a la 2.36 o más nueva: algunas pantallas la necesitan.',
        notFound: 'No encontré Git en el PATH. Instálalo y vuelve a abrir la app.'
      },
      identity: {
        title: 'Nombre y correo de los commits',
        ok: 'Configurados en la identidad global.',
        missingName: 'Falta el nombre en la identidad global.',
        missingEmail: 'Falta el correo en la identidad global.',
        missingBoth: 'Sin nombre ni correo globales: los repositorios sin perfil no pueden hacer commit.'
      },
      safeDirectory: {
        title: 'Permiso de la carpeta del repositorio',
        ok: 'Git acepta trabajar en esta carpeta.',
        dubiousOwnership: 'La carpeta pertenece a otro usuario del sistema y Git se niega a usarla hasta que se marque como confiable.'
      },
      longPaths: {
        title: 'Rutas largas',
        ok: 'Activado: los archivos con rutas de más de 260 caracteres funcionan.',
        disabled: 'Desactivado: en Windows, los archivos con rutas de más de 260 caracteres fallan al clonar y en el checkout.'
      },
      lfs: {
        title: 'Git LFS',
        ok: 'Instalado.',
        usedButMissing: 'Este repositorio usa Git LFS, pero no está instalado: los archivos grandes quedan solo como punteros.',
        notInstalled: 'No instalado. Solo hace falta en repositorios que guardan archivos grandes con LFS.'
      },
      ssh: {
        title: 'Cliente SSH',
        ok: 'Instalado. El remoto de este repositorio usa SSH.',
        notFound: 'El remoto de este repositorio usa SSH, pero no encontré el comando ssh.'
      },
      credentialHelper: {
        title: 'Administrador de credenciales',
        ok: 'Configurado para los remotos fuera de GitHub.',
        notConfigured: 'No configurado. En GitHub la app usa su propio inicio de sesión; otros servidores van a pedir usuario y contraseña.'
      },
      github: {
        title: 'Cuenta de GitHub',
        ok: 'Conectada.',
        notSignedIn: 'No conectada. Las pull requests, los colaboradores y los mensajes necesitan el inicio de sesión.',
        tokenInvalid: 'GitHub rechazó el inicio de sesión guardado. Vuelve a iniciar sesión.',
        missingRepoScope: 'El inicio de sesión no tiene el permiso repo: los repositorios privados no van a aparecer.',
        unreachable: 'No pude hablar con GitHub ahora. Revisa la conexión.'
      },
      ai: {
        title: 'Asistente IA',
        notConfigured: 'Ningún proveedor configurado. La app funciona sin la IA.',
        configured: (provider, model) => `${provider} · ${model}. Pruébalo para ver si el proveedor responde.`,
        ok: (provider, model) => `${provider} · ${model} respondió.`,
        failed: (detail) => `El proveedor no respondió: ${detail}`
      }
    }
  },
  app: {
    heading: 'Aplicación',
    about: 'Acerca de Gitloom',
    aboutHint: 'Nombre, versión y fecha de la build.'
  },
  connectedTo: (host) => `Conectado a ${host}`,
  themeAria: 'Tema de la interfaz',
  languageAria: 'Idioma de la interfaz',
  followsSystem: 'Sigue el sistema operativo'
}

const zhCN: M = {
  title: '设置',
  backToStart: '返回起始页',
  tabs: {
    label: '设置分类',
    groupWorkspace: '工作区与 Git',
    groupAi: 'AI 与助手',
    groupApp: '应用',
    general: '常规',
    generalHint: '项目集成、提交与仓库管理',
    ai: 'AI 助手',
    aiHint: '模型、密钥与服务配置',
    appearance: '外观',
    appearanceHint: '主题与界面语言',
    security: '安全',
    securityHint: '提交前敏感信息拦截',
    identity: '提交身份',
    identityHint: '当前项目与全局署名',
    aiRules: 'AI 护栏',
    aiRulesHint: '分支保护与操作日志',
    diagnostics: '环境诊断',
    diagnosticsHint: 'Git 与服务连通性检查',
    gitin: 'Gitin',
    gitinHint: '助手形象与配色'
  },
  github: {
    signOut: '退出登录',
    account: 'GitHub 账号',
    checkingSession: '正在检查登录状态…',
    signInHint: '登录后可在应用内查看与管理仓库的 Pull Request、协作者与通知。',
    signIn: '使用 GitHub 登录',
    revokeHintBefore:
      '本机令牌已清除。你的 GitHub 账号仍保留对 Gitloom 的授权，如需彻底撤销，请',
    revokeHintLink: '前往 GitHub 撤销应用访问权限',
    revokeHintAfter: '。'
  },
  commit: {
    heading: '提交行为',
    preferencesHeading: '提交信息与模板',
    autoPush: '提交后自动推送',
    autoPushHint: '在标准视图提交后自动推送至远端；工作台模式可直接使用独立的「提交并推送」按钮。',
    coAuthor: '为原项目 OpenGitDesktop 署名',
    coAuthorHint:
      '启用后，通过 Gitloom 创建的提交将在说明末尾附带原项目 OpenGitDesktop 的共同作者署名。',
    coAuthorPreview: '将在提交说明末尾追加：'
  },
  clone: {
    heading: '克隆与目录整理',
    organizeByOwner: '克隆时按账号分目录存放',
    organizeByOwnerHint:
      '克隆仓库时按「主文件夹 / 账号 / 仓库」自动归类，方便区分个人与公司项目。'
  },
  reorganize: {
    rowLabel: '重新整理仓库',
    rowHint: '将本机已有的仓库移至“文件夹 › 账号 › 仓库”目录结构。移动前会先显示预览。',
    open: '重新整理…',
    title: '重新整理仓库',
    lead: '每个仓库将移至其远程仓库 origin 所属账号的文件夹中，仓库文件夹名称保持不变。',
    folder: '主文件夹',
    noFolder: '尚未选择文件夹',
    chooseFolder: '选择文件夹…',
    scanning: '正在查找仓库…',
    rootIsRepository: '此文件夹本身就是仓库。请选择存放各个仓库的上级文件夹。',
    summary: (moves, organized) => {
      const toMove = moves === 0 ? '无需移动仓库' : moves === 1 ? '将移动 1 个仓库' : `将移动 ${moves} 个仓库`
      return organized === 0 ? `${toMove}。` : `${toMove}，另有 ${organized} 个已整理。`
    },
    skippedHeading: (n) => (n === 1 ? '将跳过 1 个仓库' : `将跳过 ${n} 个仓库`),
    reason: {
      noRemote: '未配置远程仓库 origin',
      unknownOwner: '无法从远程地址识别账号',
      targetExists: '目标位置已有同名文件夹',
      ownerFolderIsRepo: '账号文件夹本身是另一个仓库',
      hasWorktrees: '存在关联的工作树，移动后将无法使用'
    },
    safetyNote:
      '只移动文件夹，提交、分支和文件内容保持不变。请关闭在这些文件夹中打开的编辑器和终端。应用外使用旧路径的快捷方式和脚本也需要更新。',
    move: (n) => (n === 1 ? '移动 1 个仓库' : `移动 ${n} 个仓库`),
    moving: '正在移动…',
    waitingForRepo: (repo) => `账号文件夹本身是仓库 ${repo}，该仓库未能移动`,
    movingName: (name) => `正在移动 ${name}…`,
    checkingName: (name) => `正在检查 ${name}…`,
    suspectHeading: (n) => (n === 1 ? '1 个仓库未通过检查' : `${n} 个仓库未通过检查`),
    suspectNote: (problem) => `已移动，但${problem}`,
    checkProblem: {
      leftBehind: '旧文件夹中仍有仓库',
      notRepository: 'Git 无法识别新文件夹中的仓库',
      headChanged: '当前提交（HEAD）已改变',
      remoteChanged: '远程仓库 origin 已改变',
      statusFails: '在新文件夹中执行 git status 失败'
    },
    progress: (done, total) => `已完成 ${done} 个，共 ${total} 个`,
    movedSummary: (n) => (n === 0 ? '未移动任何仓库' : n === 1 ? '已移动 1 个仓库' : `已移动 ${n} 个仓库`),
    failedHeading: (n) => (n === 1 ? '1 个仓库无法移动' : `${n} 个仓库无法移动`),
    recentError: (detail) => `文件夹已移动，但无法更新最近打开的仓库列表：${detail}`,
    failure: {
      inUse: '文件夹正在使用中。请关闭在其中打开的编辑器和终端，再重新整理',
      targetExists: '目标位置已有同名文件夹',
      ownerFolderIsRepo: '账号文件夹本身是另一个仓库',
      planChanged: '预览后文件夹发生了变化',
      stranded: '无法完成或撤销移动。仓库完整保存在此隐藏文件夹中，请手动移动',
      other: '无法移动'
    }
  },
  ai: {
    heading: 'AI',
    hint: '为需要你批准操作的助手配置服务提供商、密钥和模型。'
  },
  gitin: {
    previewDark: '深色主题下的效果',
    previewLight: '浅色主题下的效果',
    look: '造型',
    lookAria: 'Gitin 的造型',
    glass: '深色玻璃',
    pearl: '珍珠色',
    white: '白色',
    color: '眼睛颜色',
    colorAria: 'Gitin 的眼睛颜色',
    colorHint: '设置眼睛和周围光晕的颜色。需要你留意或出现问题时，颜色会自动变化。',
    colors: { default: '默认蓝', cyan: '青色', green: '绿色', violet: '紫色', pink: '粉色', orange: '橙色' },
    custom: '其他颜色',
    bodyColor: '身体颜色',
    bodyColorAria: 'Gitin 的身体颜色',
    bodyColorHint: '浅色能让眼睛更醒目。',
    bodyColors: { default: '造型原色', mint: '薄荷绿', sky: '天蓝', lavender: '淡紫', peach: '蜜桃色', graphite: '石墨灰' }
  },
  appearance: {
    heading: '外观',
    theme: '主题',
    themeHint: '选择“跟随系统”后，主题会随操作系统变化。系统开启高对比度时，应用会自动使用高对比度主题。',
    themeSystem: '跟随系统',
    themeDark: '深色',
    themeLight: '浅色',
    language: '语言',
    languageHint: '选择“跟随系统”后，将使用操作系统的语言。此设置适用于界面、消息和 AI 回复。',
    languageSystem: '跟随系统'
  },
  security: {
    heading: '提交前敏感信息扫描',
    check: '启用敏感文件与密钥检测',
    checkHint:
      '每次提交前在本机扫描 .env、私钥与 API 令牌（同时覆盖更改视图与 AI 助手）；启用后发送给 AI 的上下文也会自动排除这些敏感内容。',
    modeHeading: '命中敏感内容时',
    modeAria: '发现敏感文件时的处理方式',
    warn: '提醒并由我确认',
    warnHint: '展示命中的文件与位置，允许核对后继续提交。',
    block: '直接阻止提交',
    blockHint: '只要暂存区仍包含敏感内容即禁止提交，最大程度防泄漏。',
    offHint: '启用检测后可切换处理策略。',
    coverageHeading: '检测范围',
    byName: '敏感文件名规则',
    byContent: '新增行密钥特征',
    exempt: '自动放行 .env.example 等示例模板、公钥文件（.pub）以及本次提交中删除的文件。'
  },
  identity: {
    globalHeading: '全局默认身份',
    globalHint: '兜底配置：当项目未单独设置身份、也未命中文件夹规则时默认使用此身份（保存在 ~/.gitconfig）。修改全局身份不会覆盖已单独配置的项目。',
    name: '姓名',
    email: '邮箱',
    namePlaceholder: '提交记录中显示的姓名',
    emailPlaceholder: 'you@example.com',
    save: '保存',
    saving: '正在保存…',
    saved: '已保存',
    repoHeading: '当前项目身份',
    precedenceLabel: '生效优先级',
    precedenceChain: ['当前项目 (.git/config)', '文件夹规则 (includeIf)', '全局默认 (~/.gitconfig)'],
    repoHint: '最高优先级，仅对当前仓库生效（保存在本项目的 .git/config 中）。',
    repoModeInherit: '继承全局 / 规则',
    repoModeLocal: '当前项目单独设置',
    repoInheritNote: '当前项目未设置本地覆盖，将自动沿用命中的文件夹规则或下方全局默认身份。',
    repoPartialOverride: '当前项目仅在 .git/config 单独覆盖了部分字段（其余沿用全局），点击保存可完整写入本项目配置。',
    repoQuickFill: '从规则快速填入',
    commitsAs: '当前项目提交时实际使用',
    notConfigured: '缺少姓名或邮箱，Git 将拒绝提交。',
    sourceLocal: '当前项目独立配置 (.git/config)',
    sourceProfile: (name) => `已命中规则 · ${name}`,
    sourceGlobal: '继承自全局默认',
    sourceOther: '系统级配置',
    remoteOwner: (owner) => `远程仓库归属 ${owner}`,
    mismatch: (account, email) => `此仓库属于 ${account}，但该账号的规则使用的是 ${email}。`,
    applyProfileHere: (account) => `在此项目中使用 ${account} 的身份`,
    profilesHeading: '按文件夹 / 账号自动切换',
    profilesHint:
      '适合公司与个人项目分目录存放的场景：绑定文件夹后，该目录下所有仓库都会通过 Git includeIf 自动切换身份；填写账号名后，若远端归属账号与当前提交邮箱不一致还会提前提醒。',
    noProfiles: '还没有自动切换规则。你可以在上方直接为单个项目单独配置，或在此添加按文件夹批量生效的规则。',
    addProfile: '添加自动规则',
    editProfile: '编辑',
    removeProfile: '移除',
    account: '账号',
    accountPlaceholder: 'GitHub 上显示的远程仓库所有者',
    folder: '文件夹',
    noFolder: '未指定文件夹',
    chooseFolder: '选择文件夹…',
    clearFolder: '移除文件夹',
    cancel: '取消',
    saveProfile: '保存规则',
    githubSuggestions: '来自你的 GitHub 账号',
    noreply: '隐私邮箱',
    noreplyHint: 'GitHub 会将提交关联到你的账号，同时隐藏你的邮箱地址。',
    invalidEmail: '邮箱地址无效。',
    invalidName: '请输入姓名。',
    needsAccountOrFolder: '请填写账号、选择文件夹，或同时指定两者。',
    folderSuggested: '根据“按账号整理”设置推荐',
    applyNote: '保存时，应用只会修改 ~/.gitconfig 中由它自己创建的 includeIf 行。',
    profileCount: (n) => (n === 1 ? '1 条规则' : `${n} 条规则`),
    saveError: (detail) => `无法保存：${detail}`
  },
  aiRules: {
    protectedHeading: '受保护的分支',
    protectedHint:
      '禁止 AI 在这些分支上提交、推送、合并或改写历史（即使手动批准也不执行，必须先新建分支）。末尾加 * 可匹配前缀，如 release/*。',
    branchPlaceholder: '分支名称',
    add: '添加',
    remove: (branch) => `移除 ${branch}`,
    suggestions: '建议',
    noneProtected: '没有受保护的分支。',
    confirmHeading: '审批',
    confirmDanger: '不可逆操作需点击两次确认',
    confirmDangerHint: '对于推送、合并、删除分支及其他标记为不可逆的操作，需在审批卡片上再次点击确认。',
    logHeading: '操作日志',
    logHint: '记录助手建议的更改和你的决定。日志仅保存在本机。',
    onlyThisRepo: '仅显示当前仓库',
    clear: '清空日志',
    clearConfirm: '再次点击以删除',
    empty: '暂无操作记录。助手提出更改建议时，会在这里显示。',
    emptyFiltered: '当前仓库暂无操作记录。',
    completed: '已批准并完成',
    failed: '已批准，但执行失败',
    rejected: '已拒绝',
    blocked: '已被规则阻止',
    irreversible: '不可逆',
    loadError: '无法读取日志。'
  },
  diagnostics: {
    hint: '检查 Git、相关配置及集成服务。只有点击“修复”后才会进行更改。',
    rerun: '重新检查',
    running: '正在检查…',
    allGood: '一切正常',
    issues: (n) => (n === 1 ? '1 项需要关注' : `${n} 项需要关注`),
    checkedAt: (when) => `检查时间：${when}`,
    fix: '修复',
    fixing: '正在修复…',
    willRun: '将执行',
    openIdentity: '打开提交身份设置',
    openAccount: '登录 GitHub',
    openAi: '设置 AI',
    testAi: '测试连接',
    testingAi: '正在测试…',
    failed: (detail) => `无法执行检查：${detail}`,
    statusLabel: { ok: '正常', warn: '需要关注', error: '异常', info: '信息' },
    checks: {
      git: {
        title: 'Git',
        ok: '已安装，版本符合要求。',
        outdated: '版本过旧。部分界面需要 Git 2.36 或更高版本，请升级。',
        notFound: '在 PATH 中找不到 Git。请安装 Git 后重新打开应用。'
      },
      identity: {
        title: '提交时使用的姓名和邮箱',
        ok: '已在全局身份中设置。',
        missingName: '全局身份缺少姓名。',
        missingEmail: '全局身份缺少邮箱。',
        missingBoth: '尚未设置全局姓名和邮箱，没有身份配置的仓库将无法提交。'
      },
      safeDirectory: {
        title: '仓库文件夹权限',
        ok: 'Git 允许在此文件夹中操作。',
        dubiousOwnership: '此文件夹属于其他系统用户。将其标记为可信之前，Git 会拒绝使用该文件夹。'
      },
      longPaths: {
        title: '长路径支持',
        ok: '已启用，可处理路径超过 260 个字符的文件。',
        disabled: '未启用。在 Windows 上，路径超过 260 个字符的文件会导致克隆和检出失败。'
      },
      lfs: {
        title: 'Git LFS',
        ok: '已安装。',
        usedButMissing: '此仓库使用 Git LFS，但本机尚未安装，大文件将只显示为指针文件。',
        notInstalled: '未安装。只有使用 LFS 存储大文件的仓库才需要安装。'
      },
      ssh: {
        title: 'SSH 客户端',
        ok: '已安装。此仓库通过 SSH 连接远程仓库。',
        notFound: '此仓库通过 SSH 连接远程仓库，但找不到 ssh 命令。'
      },
      credentialHelper: {
        title: '凭据管理器',
        ok: '已为 GitHub 以外的远程仓库配置。',
        notConfigured: '尚未配置。应用使用内置登录功能连接 GitHub，其他服务器会要求输入用户名和密码。'
      },
      github: {
        title: 'GitHub 账号',
        ok: '已连接。',
        notSignedIn: '未连接。请登录后再使用拉取请求、协作者和消息功能。',
        tokenInvalid: 'GitHub 拒绝了已保存的登录凭据。请重新登录。',
        missingRepoScope: '当前登录缺少 repo 权限，无法显示私有仓库。',
        unreachable: '暂时无法连接 GitHub。请检查网络连接。'
      },
      ai: {
        title: 'AI 助手',
        notConfigured: '尚未配置服务提供商。未启用 AI 时应用仍可使用。',
        configured: (provider, model) => `${provider} · ${model}。可测试连接，确认服务提供商能否响应。`,
        ok: (provider, model) => `${provider} · ${model} 已响应。`,
        failed: (detail) => `服务提供商未响应：${detail}`
      }
    }
  },
  app: {
    heading: '应用',
    about: '关于Gitloom',
    aboutHint: '名称、版本和构建日期。'
  },
  connectedTo: (host) => `已连接到 ${host}`,
  themeAria: '界面主题',
  languageAria: '界面语言',
  followsSystem: '跟随操作系统'
}

export default { 'pt-BR': ptBR, en, es, 'zh-CN': zhCN }
