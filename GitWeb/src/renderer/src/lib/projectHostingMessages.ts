const en = {
  title: 'Project integrations', auto: 'Detect from origin', git: 'Other Git server / local', platform: 'Hosting platform',
  project: 'Project web address', commit: 'Commit page URL with {sha}', ai: 'AI for commit messages', inherit: 'Use global AI settings',
  hint: 'Only generated commit messages use this service. Configure the model and server in AI settings. Chat keeps its own service.',
  modules: 'Visible modules', custom: 'Internal tool links', review: 'Merge requests', ci: 'Pipelines', members: 'Members',
  linkHint: 'Leave blank for platform defaults. Custom links open in your browser. Do not include credentials.',
  invalid: 'Use an HTTP(S) address without credentials. The commit link must contain {sha}.', failed: 'Could not save project settings.', saved: 'Saved',
  open: 'Open project in browser'
}
export const hostingMessages = {
  en,
  'zh-CN': {
    title: '项目集成', auto: '从 origin 自动识别', git: '其他 Git 服务 / 本地仓库', platform: '托管平台',
    project: '项目网页地址', commit: '提交详情地址，使用 {sha} 代表提交哈希', ai: '提交信息生成服务', inherit: '沿用全局 AI 设置',
    hint: '仅用于生成提交信息。模型及服务地址在 AI 设置中配置，聊天仍使用原来的服务。',
    modules: '显示模块', custom: '内部工具链接', review: '合并请求', ci: '流水线', members: '项目成员',
    linkHint: '留空时使用平台默认地址。自定义链接在浏览器中打开，请勿填写凭据。',
    invalid: '请使用不含凭据的 HTTP(S) 地址。提交详情地址必须包含 {sha}。', failed: '项目设置保存失败。', saved: '已保存',
    open: '在浏览器中打开项目'
  },
  'pt-BR': {
    title: 'Integrações do projeto', auto: 'Detectar pelo origin', git: 'Outro servidor Git / local', platform: 'Plataforma',
    project: 'Endereço web do projeto', commit: 'URL do commit com {sha}', ai: 'IA para mensagens de commit', inherit: 'Usar IA global',
    hint: 'Só para gerar mensagens de commit. Configure modelo e servidor em IA. O chat mantém seu serviço.',
    modules: 'Módulos visíveis', custom: 'Links de ferramentas internas', review: 'Solicitações de mesclagem', ci: 'Pipelines', members: 'Membros',
    linkHint: 'Deixe em branco para usar o padrão da plataforma. Links personalizados abrem no navegador. Não inclua credenciais.',
    invalid: 'Use HTTP(S) sem credenciais. Inclua {sha} no link do commit.', failed: 'Não foi possível salvar as configurações.', saved: 'Salvo',
    open: 'Abrir projeto no navegador'
  },
  es: {
    title: 'Integraciones del proyecto', auto: 'Detectar desde origin', git: 'Otro servidor Git / local', platform: 'Plataforma',
    project: 'Dirección web del proyecto', commit: 'URL del commit con {sha}', ai: 'IA para mensajes de commit', inherit: 'Usar IA global',
    hint: 'Solo para generar mensajes de commit. Configura el modelo y el servidor en IA. El chat mantiene su servicio.',
    modules: 'Módulos visibles', custom: 'Enlaces de herramientas internas', review: 'Solicitudes de fusión', ci: 'Pipelines', members: 'Miembros',
    linkHint: 'Deja en blanco para usar los valores de la plataforma. Los enlaces personalizados se abren en el navegador. No incluyas credenciales.',
    invalid: 'Usa HTTP(S) sin credenciales. Incluye {sha} en el enlace del commit.', failed: 'No se pudo guardar la configuración.', saved: 'Guardado',
    open: 'Abrir proyecto en el navegador'
  }
}
