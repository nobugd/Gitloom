// Strings shared by several screens, plus the app shell (App.tsx).

const ptBR = {
  cancel: 'Cancelar',
  close: 'Fechar',
  confirm: 'Confirmar',
  save: 'Salvar',
  delete: 'Excluir',
  retry: 'Tentar novamente',
  loading: 'Carregando…',
  dismissError: 'Fechar aviso de erro',
  dismissSuccess: 'Fechar aviso de sucesso',
  resizeAiChat: 'Redimensionar chat de IA',
  aiChat: 'Chat de IA',
  openAiChat: 'Conversar com o Gitin',
  // Gitin (said "guitin"), the assistant: friendly, warm and welcoming, like a friend at your side.
  gitin: {
    name: 'Gitin',
    hello: (hour: number) =>
      `${hour >= 5 && hour < 12 ? 'Bom dia' : hour >= 12 && hour < 18 ? 'Boa tarde' : 'Boa noite'}!`,
    welcome:
      'Bora cuidar do seu repositório? Me pede o que precisar: um commit, uma branch, um PR ou só uma explicação.',
    status: {
      idle: 'Tô por aqui',
      sleeping: 'Cochilando…',
      thinking: 'Pensando…',
      working: 'Mexendo no repo…',
      idea: 'Tenho uma resposta!',
      pending: (n: number) => (n === 1 ? 'Esperando seu OK' : `${n} OKs pendentes`),
      error: 'Algo deu errado'
    },
    menu: {
      openChat: 'Abrir conversa',
      newChat: 'Nova conversa',
      dockChat: 'Fixar na barra lateral',
      floatChat: 'Abrir como painel flutuante',
      customizeLook: 'Personalizar aparência',
      aiSettings: 'Configurações de IA',
      aiRules: 'Regras e ações de IA',
      resetPosition: 'Voltar para o canto',
      clearChat: 'Limpar conversa'
    }
  }
}

type M = typeof ptBR

const en: M = {
  cancel: 'Cancel',
  close: 'Close',
  confirm: 'Confirm',
  save: 'Save',
  delete: 'Delete',
  retry: 'Try again',
  loading: 'Loading…',
  dismissError: 'Dismiss error',
  dismissSuccess: 'Dismiss success message',
  resizeAiChat: 'Resize AI chat',
  aiChat: 'AI chat',
  openAiChat: 'Talk to Gitin',
  gitin: {
    name: 'Gitin',
    hello: (hour) =>
      `${hour >= 5 && hour < 12 ? 'Good morning' : hour >= 12 && hour < 18 ? 'Good afternoon' : 'Good evening'}!`,
    welcome:
      'Shall we look after your repository? Ask me for whatever you need: a commit, a branch, a PR or just an explanation.',
    status: {
      idle: "I'm around",
      sleeping: 'Napping…',
      thinking: 'Thinking…',
      working: 'Working on the repo…',
      idea: 'Got an answer!',
      pending: (n) => (n === 1 ? 'Waiting for your OK' : `${n} OKs pending`),
      error: 'Something went wrong'
    },
    menu: {
      openChat: 'Open chat',
      newChat: 'New chat',
      dockChat: 'Open docked sidebar',
      floatChat: 'Open as floating panel',
      customizeLook: 'Customize appearance',
      aiSettings: 'AI assistant settings',
      aiRules: 'AI rules & log',
      resetPosition: 'Return to corner',
      clearChat: 'Clear conversation'
    }
  }
}

const es: M = {
  cancel: 'Cancelar',
  close: 'Cerrar',
  confirm: 'Confirmar',
  save: 'Guardar',
  delete: 'Eliminar',
  retry: 'Reintentar',
  loading: 'Cargando…',
  dismissError: 'Cerrar aviso de error',
  dismissSuccess: 'Cerrar aviso de éxito',
  resizeAiChat: 'Redimensionar chat de IA',
  aiChat: 'Chat de IA',
  openAiChat: 'Hablar con Gitin',
  gitin: {
    name: 'Gitin',
    hello: (hour) =>
      `${hour >= 5 && hour < 12 ? '¡Buenos días' : hour >= 12 && hour < 20 ? '¡Buenas tardes' : '¡Buenas noches'}!`,
    welcome:
      '¿Cuidamos tu repositorio? Pídeme lo que necesites: un commit, una rama, un PR o solo una explicación.',
    status: {
      idle: 'Por aquí ando',
      sleeping: 'Echando una siesta…',
      thinking: 'Pensando…',
      working: 'Trabajando en el repo…',
      idea: '¡Tengo una respuesta!',
      pending: (n) => (n === 1 ? 'Esperando tu OK' : `${n} OK pendientes`),
      error: 'Algo salió mal'
    },
    menu: {
      openChat: 'Abrir chat',
      newChat: 'Nueva conversación',
      dockChat: 'Abrir acoplado al lateral',
      floatChat: 'Abrir como panel flotante',
      customizeLook: 'Personalizar apariencia',
      aiSettings: 'Ajustes de IA',
      aiRules: 'Reglas y acciones de IA',
      resetPosition: 'Volver a la esquina',
      clearChat: 'Limpiar conversación'
    }
  }
}

const zhCN: M = {
  cancel: '取消',
  close: '关闭',
  confirm: '确认',
  save: '保存',
  delete: '删除',
  retry: '重试',
  loading: '正在加载…',
  dismissError: '关闭错误提示',
  dismissSuccess: '关闭成功提示',
  resizeAiChat: '调整 AI 对话窗口大小',
  aiChat: 'AI 对话',
  openAiChat: '与 Gitin 对话',
  gitin: {
    name: 'Gitin',
    hello: (hour) => (hour >= 5 && hour < 12 ? '早上好！' : hour >= 12 && hour < 18 ? '下午好！' : '晚上好！'),
    welcome: '一起打理仓库吧！想创建提交、新建分支、发起 PR，或是弄懂某个操作，都可以问我。',
    status: {
      idle: '我在呢',
      sleeping: '打个盹…',
      thinking: '正在思考…',
      working: '正在处理仓库…',
      idea: '有答案了！',
      pending: (n) => (n === 1 ? '等你批准' : `有 ${n} 项操作等你批准`),
      error: '出了点问题'
    },
    menu: {
      openChat: '打开对话',
      newChat: '新建对话',
      dockChat: '在侧边栏固定打开',
      floatChat: '以悬浮窗打开',
      customizeLook: '外观与形象设置',
      aiSettings: 'AI 助手设置',
      aiRules: 'AI 操作规则',
      resetPosition: '归位到右下角',
      clearChat: '清空当前对话'
    }
  }
}

export { ptBR, en, es, zhCN }
export default { 'pt-BR': ptBR, en, es, 'zh-CN': zhCN }
