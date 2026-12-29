export default import.meta.glob(['../../../shared/i18n/messages/*.ts', '!../../../shared/i18n/messages/main.ts'], {
  eager: true,
  query: '?locale=pt-BR',
  import: 'ptBR'
})
