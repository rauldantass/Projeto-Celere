import { app, shell, BrowserWindow, ipcMain, session } from 'electron'
import { join } from 'path'
import { PDFParse } from 'pdf-parse'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import { autoUpdater } from 'electron-updater'
import icon from '../../resources/icon.png?asset'
import beepAsset from '../../resources/beeptdx.mp3?asset'
import beepAsset2 from '../../resources/bip.mp3?asset'
import {buscarProfissional} from './scripts/buscarProfissionais'
import * as cheerio from 'cheerio'
import dotenv from 'dotenv'
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { pathToFileURL } from "node:url";
import { definirUnidade } from '../renderer/services/dbcursor'
import { EdgeTTS } from 'node-edge-tts'




dotenv.config();
const login = process.env.LOGIN_DEV || "";
const senha = process.env.SENHA_DEV || "";


let dadoslogin
let mainWindow
let dadosLoginFormatados
let hasUpdate = false

const baseUrl = "https://sistema.saudepublica.digital"
let cidadeSelecionada = ''

function getCelerePath(suffix = '') {
  if (!/^[a-z0-9-]+$/.test(cidadeSelecionada)) {
    throw new Error('Selecione uma cidade antes de fazer requisições ao Célere.')
  }

  return `/celere.${cidadeSelecionada}${suffix}`
}

function getCelereUrl(suffix = '') {
  return `${baseUrl}${getCelerePath(suffix)}`
}








//janela do pdf
async function imprimirPdfBase64(base64) {
    const pdfPath = path.join(
        os.tmpdir(),
        `relatorio-${Date.now()}.pdf`
    );

    const pdfBase64 = base64
        // .replace(/^data:application\/pdf;base64,/, "")
        // .replace(/\s/g, "");

    fs.writeFileSync(
        pdfPath,
        Buffer.from(pdfBase64, "base64")
    );


    const pdfWindow = new BrowserWindow({
        width: 900,
        height: 700,
        show: true
    });

    await pdfWindow.loadURL(
        pathToFileURL(pdfPath).toString()
    );

    pdfWindow.webContents.on("did-finish-load", () => {
        pdfWindow.webContents.print({
            silent: false,
            printBackground: true
        });
    });

    pdfWindow.on("closed", () => {
        try {
            fs.unlinkSync(pdfPath);
        } catch (error) {
            console.error(
                "Erro ao apagar PDF temporário:",
                error
            );
        }
    });
}











function createWindow() {
  // Create the browser window.
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
    webPreferences: {
      partition: "persist:saude-session",
      contextIsolation: false,
      nodeIntegration: true,
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

//WHENR READY ---------------------------------------------
app.whenReady().then(async () => {
  autoUpdater.autoDownload = true

  autoUpdater.on('update-available', () => {
    hasUpdate = true
  })

  autoUpdater.on('update-downloaded', () => {
    setTimeout(() => {
      autoUpdater.quitAndInstall()
    }, 10000)

  })

  await autoUpdater.checkForUpdates()


  const ses = session.fromPartition("persist:saude-session");
  //limpa cache
  await ses.clearStorageData();
  await ses.clearCache();
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC MAIN WINDOW FUNCOES   ---------------------------------------------------------------------------------------------------------------------------------
  ipcMain.on('ping', () => console.log('png'))
  ipcMain.handle('dados-login', () => {
    return dadoslogin
  })

  ipcMain.handle('get-dados-formatados', () => {
    return dadosLoginFormatados
  })

  ipcMain.handle("imprimir-pdf-base64", async (_, base64) => {
    return await imprimirPdfBase64(base64);
  });

  ipcMain.handle('selecionar-cidade', (_event, cidade) => {
    if (typeof cidade !== 'string' || !/^[a-z0-9-]+$/.test(cidade)) {
      throw new Error('Cidade selecionada inválida.')
    }

    cidadeSelecionada = cidade
    return cidadeSelecionada
  })



  //ENvia as info após o login
  async function sendDadosUnidade(dados){
    dadoslogin = dados

    mainWindow.webContents.send('login-atualizado', dadoslogin)
  }
  






  // Abre a janela de login e vai pra celere
  ipcMain.on('open-login-page', () => {
    if (!cidadeSelecionada) {
      console.error('A janela de login não foi aberta porque nenhuma cidade foi selecionada.')
      return
    }

    const loginWindow = new BrowserWindow({
      width: 1100,
      height: 700,
      show: true,
      autoHideMenuBar: true,
      title: 'Login',
      
      ...(process.platform === 'linux' ? { icon } : {}),
      webPreferences: {
        partition: "persist:saude-session",
        contextIsolation: false,
        nodeIntegration: true,
        preload: join(__dirname, '../preload/index.js'),
        sandbox: false
      }
    })

    const onLoginButtonClick = (event, dados) => {
      if (event.sender !== loginWindow.webContents) return
      if (
        !dados ||
        typeof dados.nome !== 'string' ||
        typeof dados.unidade !== 'string'
      ) {
        console.error('Não foi possível registrar o clique em Entrar: campos inválidos.')
        return
      }

      definirUnidade(dados.nome, dados.unidade)
    }

    ipcMain.on('login-button-clicked', onLoginButtonClick)
    loginWindow.once('closed', () => {
      ipcMain.removeListener('login-button-clicked', onLoginButtonClick)
    })

    loginWindow.loadURL(getCelereUrl())

    loginWindow.webContents.on("did-finish-load", () => {
      // [REDACTED]
      

      loginWindow.webContents.executeJavaScript(`
          document.querySelector("#inputUsuario").value = '${login}'
        `)

      loginWindow.webContents.executeJavaScript(`
          document.querySelector("#inputSenha").value = '${senha}'
        `)

      if (loginWindow.webContents.getURL().toLowerCase().includes("login")){
        loginWindow.webContents.executeJavaScript(`
          (() => {
            if (window.__celereLoginClickListenerInstalled) return;
            window.__celereLoginClickListenerInstalled = true;

            document.addEventListener("click", (event) => {
              const target = event.target;
              if (!(target instanceof Element) || !target.closest(".btn.-enter")) return;

              const userInput = document.querySelector("#inputUsuario");
              const unitInput = document.querySelector("#inputSenha");
              window.electron.registrarCliqueEntrar({
                nome: userInput ? userInput.value : "",
                unidade: unitInput ? unitInput.value : ""
              });
            }, true);
          })();
        `)
          .catch((error) => {
            console.error('Falha ao instalar o listener do botão Entrar:', error)
          })
      }

      
      
    })

    loginWindow.webContents.on("did-navigate", async (event, url) => {
      console.log(url)
      const cookies = await session
      .fromPartition("persist:saude-session")
      .cookies.get({})
      console.log(cookies)

      
      
      if (url.includes("/pep") || url.endsWith("/adm")) {
        
        console.log("fechou")
        setTimeout(async () => {
          const textos = await loginWindow.webContents.executeJavaScript(`
              [...document.querySelectorAll('.greeting-text')]
                  .map(el => el.textContent.trim());
          `);
          console.log(textos)

          await sendDadosUnidade(textos)


          //formatando dados apos o login para salvar na variavel global aqui no main
          const [nome, ocupacao] = textos[0]
          .replace("Bem vindo ", "")
          .split(":")
          const unidade = textos[1].replace("Estabelecimento: ", "")

          dadosLoginFormatados = {
            nome: nome.trim(),
            ocupacao: ocupacao.trim(),
            unidade: unidade.trim()
          }
          try {
            console.log("")
          } catch (error) {
            console.error('Falha ao registrar a unidade após o login:', error)
          }
          //- --- - -- - --- - -- - --- - -- - --- - -- 


          setTimeout(() => {
            loginWindow.close()
          }, 500)
        }, 1000)
      }
    })

    
  })


  //PRINT COOKIES
  ipcMain.on('console-log-cookies', async () => {
    const cookies = await session
    .fromPartition("persist:saude-session")
    .cookies.get({})
    console.log(cookies)
  })

  //GET VERSION
  ipcMain.handle('get-version', async () => {
    return app.getVersion()
  })

  //BUSCA PROFISSIONAL
  ipcMain.handle('buscar-profissional', async (event, dados) => {
    const response = await buscarProfissional(dados, getCelereUrl())
    console.log(response)
    return response
  })

  //get fast medic session
  ipcMain.handle('get-fast-medic-session', async () => {
    const ses = session.fromPartition("persist:saude-session");
    const [cookie] = await ses.cookies.get({name: "FAST_SessionId"})

    // console.log(cookie?.value)
    return cookie?.value ?? null
  })

  //da get em todas as agendas na unidade logada
  ipcMain.handle('consultar-profissionais-com-agendas', async () => {
    const ses = session.fromPartition("persist:saude-session");
    const agendasURL = getCelereUrl('/Pep/Agenda/ConsultaAgendamentoInicialToMaster')

    const resposta = await ses.fetch(agendasURL)
    const html = await resposta.text()

    const $ = cheerio.load(html)

    const select =  $("#ConsultaAgendamento_ControlComboProfissional")

    // console.log(select.html())
    // console.log(select.attr("id,.d"))
    
    const profissionais = [];

    select.find("option").each((_, option) => {
      profissionais.push({
        value: $(option).attr("value"),
        texto: $(option).text().trim(),
      });
    });

    // console.log(profissionais)

    return profissionais;
  })

  //Request pra verificar horarios com agendamentos de um dia especifico
  ipcMain.handle('verificar-horarios-do-dia', async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session");
    const requestDiaEspeficico = getCelereUrl('/Pep/Agenda/ConsultaListaHorariosAgendaProfissional')

    const resposta = await ses.fetch(requestDiaEspeficico, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: JSON.stringify(dados)
    })
    const html = await resposta.text()
    // console.log("VAGAS DO DIA NA CONSULTA AGENDA : ", html)

    const $ = cheerio.load(html)

    const horarios = []

    $("#grdConsultaAgendamentoHorarios tr").each((_, tr) => {
      const tds = $(tr).find("td")

      horarios.push({
        hora: $(tds[0]).text().trim(),
        usuario: $(tds[1]).text().trim(),
        tipo: $(tds[2]).text().trim(),
        observacao: $(tds[3]).text().trim(),

        // atributos úteis do <tr>
        horaConsulta: $(tr).attr("data-horaconsulta"),
        horaComparecimento: $(tr).attr("data-horacomparecimento"),
        seqAgenda: $(tr).attr("data-seqagenda"),
        codParametroAgenda: $(tr).attr("data-codparametroagenda"),
        liberaUso: $(tr).attr("data-liberauso") === "True",
        encaixe: $(tr).attr("data-indencaixe") === "True",
        codParametroAgenda: $(tr).attr("data-codparametroagenda"),
      })
    })
    // console.log(horarios[0])
    return horarios
  })


  // GET cidadaoID by cns
  ipcMain.handle('get-user-id-by-cns', async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session");

    const cidadaoInfo = await ses.fetch(
      getCelereUrl('/CompartilhadoUsuario/BuscaUsuarioPorCartaoPesquisaUsuario'),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: JSON.stringify(dados)
      }
    );

    const texto = await cidadaoInfo.text();
    const json = JSON.parse(JSON.parse(texto));
    
    // console.log(json)
    // console.log(json[0])
    // console.log("texto: " + texto)
    // console.log("---------------")
    if (texto == "[]") {
      return "erro"
    } else {
      return json?.[0]
    }

    
  })


  // RETORNA SE O GITHUB TEM ATUALIZAÇÕES
  ipcMain.handle('has-update', async () => {
    if (hasUpdate) {
      return true
    } else {
      return false
    }
  })








  // GET DADOS DO DOUTOR PELO CRM
  ipcMain.handle('get-dados-doutor', async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session");


    const response = await ses.fetch(
      getCelereUrl('/CompartilhadoProfissional/ListarProfissionalConselho'),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: JSON.stringify(dados)
      }
    );

    const texto = await response.text();
    return JSON.parse(JSON.parse(texto));
  })








  //get nome do paciente (geralmente para fins de logs)
  ipcMain.handle('get-nome-do-paciente', async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session");

    const cidadaoInfo = await ses.fetch(
      getCelereUrl('/CompartilhadoUsuario/BuscaUsuarioPorCartaoPesquisaUsuario'),
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: JSON.stringify(dados)
      }
    );

    const texto = await cidadaoInfo.text();
    const json = JSON.parse(JSON.parse(texto));
    
    // console.log(json)
    // console.log(json[0])
    console.log("texto: " + texto)
    // console.log("---------------")
    if (texto == "[]") {
      return "erro"
    } else {
      return json?.[0].NomUsuario
    }
    
  })




  //AGENDAR INDIVIDUALMENTE UM USUARIO
  ipcMain.handle('agendar-usuario-por-cpfoucns', async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session");

    // console.log("MAIN RECEBEU:", dados.seqAgenda);
    // console.log(JSON.stringify(dados, null, 2));

    const resposta = await ses.fetch(getCelereUrl('/Pep/Agenda/MarcarConsulta'), {
      method: "POST",
      headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest"
        },
        body: JSON.stringify(dados)
      });

      const parsed = await JSON.parse(JSON.parse(await resposta.text()))
      console.log({"resultado": "Paciente Agendado",
        "vaga": parsed.Resultado.seqAgenda,
      })

      if (resposta.ok) {
      return {
        sucesso: true,
      };
    }

    return {
      sucesso: false,
    };

    })




    //REQUEST INICIAL PARA PEGAR ALGUNS DADOS NECESSARIOS PARA O AGENDAMENTO DE COLETA DE EXAME
    ipcMain.handle('iniciar-processo-agendamento-coleta', async (event, dados) => {
      const ses = session.fromPartition("persist:saude-session");

      const resposta = await ses.fetch(getCelereUrl('/Pep/Recepcao/SalvarRecepcao'), {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest"
          },
          body: JSON.stringify(dados)
        });

        
        const texto = await resposta.text()
        return JSON.parse(JSON.parse(texto))
      })





    //AGENDAMENTO UNICO PARA COLETA DE EXAME COM EXAME GENERICO
    ipcMain.handle('agendar-coleta-de-exame-generico', async (event, dados) => {
      const ses = session.fromPartition("persist:saude-session");
    
      const resposta = await ses.fetch(getCelereUrl('/Pep/SolicitacaoProcedimentos/SolicitarProcedimentos'), {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest"
          },
          body: JSON.stringify(dados)
        });
        const texto = await resposta.text()
        return JSON.parse(JSON.parse(texto))
      
    
    })








    //REQUEST PRA ABRIR A AGENDA DE COLETAS E PEGAR ALGUNS DADOS NECESSARIOS
    ipcMain.handle('iniciar-marcacao-de-data-de-coleta-para-exame', async (event, dados) => {

      const ses = session.fromPartition("persist:saude-session");

      const resposta = await ses.fetch(getCelereUrl('/Pep/AgendamentoColetaExame/CarregarAgendamentoColetaExame'), {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest"
          },
          body: JSON.stringify(dados)
        });
        const texto = await resposta.text()
        return JSON.parse(JSON.parse(texto))
    })


    //REQUEST QUE MARCA O DIA PARA A COLETA DO EXAME GENERICO
    ipcMain.handle('marcar-dia-coleta-do-exame-generico', async (event, dados) => {
      const ses = session.fromPartition("persist:saude-session");

      const resposta = await ses.fetch(getCelereUrl('/Pep/AgendamentoColetaExame/SalvarAgendamentoColeta'), {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "X-Requested-With": "XMLHttpRequest"
          },
          body: JSON.stringify(dados)
        });
        const texto = await resposta.text()
        console.log("resposta do marcar-dia-coleta-do-exame-generico", texto)
        return JSON.parse(JSON.parse(texto))
    })









    ////LIMPAR LOGIN E DADOS DA SESSAO
  ipcMain.handle('limpar-sessao', async () => {
      const ses = session.fromPartition('persist:saude-session')

      await ses.clearStorageData({
          storages: [
              'cookies',
              'localstorage',
              'indexdb',
              'serviceworkers',
              'cachestorage'
          ]
      })
      dadoslogin = null

      await ses.clearCache()

      return true
  })


  //GET LISTA COM HORARIOS PARA DELETAR
  ipcMain.handle("get-lista-com-horarios-para-deletar", async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session");


    const resposta = await ses.fetch(getCelereUrl('/Pep/Agenda/ListaHorariosAgendaProfissionalParaRemanejar'),  {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: JSON.stringify(dados)
    })

    const parsed = await resposta.json()
    const parsed2 = JSON.parse(parsed)
    
    // console.log("parsed2.Resultado: ", parsed2.Resultado)
    return parsed2.Resultado


    // console.log("resposta: " + await resposta.json())
  })



  //EXCLUIR UM UNICO AGENDAMENTO
  ipcMain.handle("deletar-agendamento-usuario", async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session");
    const resposta = await ses.fetch(getCelereUrl('/Pep/Agenda/ExcluirAgendamento'),  {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: JSON.stringify(dados)
    })
    return await resposta.json()
  })



  // GET OPÇOES DE BLOQUEIO
  ipcMain.handle("get-opcoes-bloqueio", async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session")

    const response = await ses.fetch(
        getCelereUrl('/Pep/Agenda/ListaHorariosAgendaProfissional'),
        {
            method: "POST",
            headers: {
                "Content-Type": "application/json",
                "X-Requested-With": "XMLHttpRequest",
                "Referer": getCelereUrl('/Pep/Agenda/AgendamentoAdmInicialToMaster')
            },
            body: JSON.stringify(dados)
        }
    )

    const $ = cheerio.load(await response.text())

    let options = []

    $("[id^='Agendamento_TipoAgendamento']").each((_, select) => {

        const currentOptions = $(select)
            .find("option")
            .map((_, option) => ({
                value: $(option).attr("value") ?? "",
                text: $(option).text().trim()
            }))
            .get()

        if (currentOptions.length > 1) {
            options = currentOptions
            return false
        }
    })

    return options
})


  //FAZ UM BLOQUEIO ADMINISTRATIVO DE UM HORARIO
  ipcMain.handle("bloqueio-adm-unico", async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session");

    // console.log(dados)
    // console.log(JSON.stringify(dados))
    
    const response = await ses.fetch(getCelereUrl('/Pep/Agenda/AgendarAdm'),  {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
        "Referer": getCelereUrl('/Pep/Agenda/AgendamentoAdmInicialToMaster')
      },
      body: JSON.stringify(dados)
    })

    
  })











  //BLOQUEIO ADMINISTRATIVO EM LOTE (varias vagas de um mesmo dia numa unica chamada)
  //Diferente do "bloqueio-adm-unico", este devolve o resultado para a tela saber se funcionou
  ipcMain.handle("bloqueio-adm-lote", async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session");

    try {
      const response = await ses.fetch(getCelereUrl('/Pep/Agenda/AgendarAdm'),  {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "X-Requested-With": "XMLHttpRequest",
          "Referer": getCelereUrl('/Pep/Agenda/AgendamentoAdmInicialToMaster')
        },
        body: JSON.stringify(dados)
      })

      return { ok: response.ok, status: response.status }
    } catch (error) {
      console.error("Erro no bloqueio em lote:", error)
      return { ok: false, status: 0, erro: error.message }
    }
  })



  //get na pagina de filas de atendimento
  ipcMain.handle("get-filas-page", async (event) => {
    const ses = session.fromPartition("persist:saude-session");
    const response = await ses.fetch(getCelereUrl('/Pep/Fila/FilaInicial'),  {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest"
      },
    })
    const resposta = await response.text()
    return resposta
  })


  //REQUEST GENERICO DE POST, MANDA UM JSON, RECEBE UM JSON
  ipcMain.handle("simple-post-request", async (event, url, dados) => {
    if (typeof url !== 'string' || !url.startsWith('/')) {
      throw new Error('Endpoint inválido para simple-post-request.')
    }

    const endpoint = url.replace(/^\/celere\.[^/]+/i, '')
    const ses = session.fromPartition("persist:saude-session");
    const response = await ses.fetch(getCelereUrl(endpoint),  {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest"
      },
      body: JSON.stringify(dados)
    })

    

    const resposta = await response.text()
    return resposta
  })


















  //EXTRAIR TEXTOS DO PDF DO PEC
  ipcMain.handle('extrair-texto-pdf', async (event, dados) => {
    try {
      const parser = new PDFParse({ data: Buffer.from(dados) })
      const resultado = await parser.getText()
      await parser.destroy()

      return { sucesso: true, texto: resultado.text }
    } catch (error) {
      console.error('Erro ao extrair texto do PDF:', error)
      return { sucesso: false, erro: error.message }
    }
  })


  // FECHAR APP CASO KILLSWITCH ESTEJA ATIVO
  ipcMain.handle("close-electron", () => {
    app.quit()  
  })










  // BUSCA NA BARRA DA RECEPCAO
  ipcMain.handle('busca-recepcao', async (event, dados) => {
    const ses = session.fromPartition("persist:saude-session");

    const resposta = await ses.fetch(getCelereUrl('/CompartilhadoUsuario/GridResultadoPesquisa'),  {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Requested-With": "XMLHttpRequest",
        "Origin": "https://sistema.saudepublica.digital",
        "Referer": getCelereUrl('/Pep/Recepcao/RecepcaoInicialToMaster')
      },
      body: JSON.stringify(dados)
    })
    const parsed = await resposta.text()
    const parsed2 = JSON.parse(JSON.parse(parsed))
    // console.log(parsed2)
    // console.log(typeof parsed2)
    return parsed2
  })

























  //GERADOR DE VOZ, PAINEL


  ipcMain.handle("tts:beep", async () => {
      return fs.promises.readFile(beepAsset2);
  });

  ipcMain.handle("tts:falar", async (event, texto) => {
      try {
          const arquivo = path.join(
              app.getPath("temp"),
              `chamada-${Date.now()}.mp3`
          );

          const tts = new EdgeTTS({
              voice: "pt-BR-AntonioNeural",
              lang: "pt-BR"
          });

          await tts.ttsPromise(texto, arquivo);

          const audioBuffer = fs.readFileSync(arquivo);

          fs.unlinkSync(arquivo);

          return {
              sucesso: true,
              audio: audioBuffer
          };

      } catch (error) {
          console.error(error);

          return {
              sucesso: false,
              erro: error.message
          };
      }
  });

    





  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

