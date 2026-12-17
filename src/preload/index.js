import { contextBridge, ipcRenderer } from 'electron'
import { electronAPI } from '@electron-toolkit/preload'

// Custom APIs for renderer
const api = {}

// Use `contextBridge` APIs to expose Electron APIs to
// renderer only if context isolation is enabled, otherwise
// just add to the DOM global.
if (process.contextIsolated) {
  try {
    contextBridge.exposeInMainWorld('electron', electronAPI)
    contextBridge.exposeInMainWorld('api', api)
  } catch (error) {
    console.error(error)
  }
} else {
  //mediador de funcoes
  window.electron = {
    openLoginPage: () => ipcRenderer.send('open-login-page'),
    registrarCliqueEntrar: (dados) => ipcRenderer.send('login-button-clicked', dados),
    selecionarCidade: (cidade) => ipcRenderer.invoke('selecionar-cidade', cidade),
    consoleLogCookies: () => ipcRenderer.send('console-log-cookies'),
    getFastMedicSession: () => ipcRenderer.invoke('get-fast-medic-session'),
    dadosLogin: () => ipcRenderer.invoke('dados-login'),
    buscarProfissional: (dados) => ipcRenderer.invoke('buscar-profissional', dados),
    consultarProfissionaisComAgendas: () => ipcRenderer.invoke('consultar-profissionais-com-agendas'),
    verificarHorariosDoDia: (dados) => ipcRenderer.invoke('verificar-horarios-do-dia', dados),
    getUserIDByCNS: (dados) => ipcRenderer.invoke('get-user-id-by-cns', dados),
    agendarUsuarioPorCPFouCNS: (dados) => ipcRenderer.invoke('agendar-usuario-por-cpfoucns', dados),
    sendDadosUnidade: (callback) => {ipcRenderer.on('login-atualizado', (_event, dados) => {callback(dados)})},
    limparCache: () => ipcRenderer.invoke('limpar-sessao'),
    getListaComHorariosParaDeletar: (dados) => ipcRenderer.invoke('get-lista-com-horarios-para-deletar', dados),
    deletarHorario: (dados) => ipcRenderer.invoke('deletar-agendamento-usuario', dados),
    buscaRecepcao: (dados) => ipcRenderer.invoke('busca-recepcao', dados),
    getOpcoesBloqueio: (dados) => ipcRenderer.invoke('get-opcoes-bloqueio', dados),
    bloqueioADMUnico: (dados) => ipcRenderer.invoke('bloqueio-adm-unico', dados),
    bloqueioADMLote: (dados) => ipcRenderer.invoke('bloqueio-adm-lote', dados),
    getVersion: () => ipcRenderer.invoke('get-version'),
    getDadosFormatados: () => ipcRenderer.invoke('get-dados-formatados'),
    extrairTextoPdf: (pdfBuffer) => ipcRenderer.invoke('extrair-texto-pdf', pdfBuffer),
    closeElectron: () => ipcRenderer.invoke('close-electron'),
    getNomeDoPaciente: (dados) => ipcRenderer.invoke('get-nome-do-paciente', dados),
    AgendarColetaDeExameGenerico: (dados) => ipcRenderer.invoke('agendar-coleta-de-exame-generico', dados),
    iniciarProcessoAgendamentoColeta: (dados) => ipcRenderer.invoke('iniciar-processo-agendamento-coleta', dados),
    getDadosDoutor: (dados) => ipcRenderer.invoke('get-dados-doutor', dados),
    iniciarMarcacaoDeDataDeColetaParaExame: (dados) => ipcRenderer.invoke('iniciar-marcacao-de-data-de-coleta-para-exame', dados),
    marcarDiaColetaDoExameGenerico: (dados) => ipcRenderer.invoke('marcar-dia-coleta-do-exame-generico', dados),
    getFilasPage: () => ipcRenderer.invoke('get-filas-page'),
    simplePostRequest: (url, dados) => ipcRenderer.invoke('simple-post-request', url, dados),
    imprimirPDFBase64: (base64) => ipcRenderer.invoke('imprimir-pdf-base64', base64),
    hasUpdate: () => ipcRenderer.invoke('has-update'),
    tocarBeep: () => ipcRenderer.invoke("tts:beep"),
    falar: (texto) => ipcRenderer.invoke("tts:falar", texto)
  }
  window.api = api
}
