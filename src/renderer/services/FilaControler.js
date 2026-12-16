
import * as cheerio from 'cheerio'


async function getFilasPage() {
    const FAST_SessionId = await window.electron.getFastMedicSession();

    const url =
        "/celere.embudasartes/Pep/Fila/BuscaPainelPorFilaAcaoDestino";

    const dados = {
        session: FAST_SessionId
    };

    const filas = await window.electron.simplePostRequest(url, dados);

    const $ = cheerio.load(filas);

    const filasJson = [];

    $("tr.table-tr.pointer").each((index, element) => {
        const dataModel = $(element).attr("data-model");

        if (!dataModel) return;

        try {
        const fila = JSON.parse(dataModel);

        filasJson.push(fila);
        } catch (error) {
        console.error(
            `Erro ao converter data-model da fila ${index}:`,
            error
        );
        }
    });

    return filasJson;
}










async function getPacientesFila(dadosDaFila) {
    const fastSession = await window.electron.getFastMedicSession();

    dadosDaFila.session = fastSession;

    const url = "/celere.embudasartes/Pep/Fila/BuscaPainelPorFilaUsuario";

    const response = await window.electron.simplePostRequest(
        url,
        dadosDaFila
    );

    const dataModels = [];

    const inicioTag = 'data-model="';

    let posicao = 0;

    while (true) {
        const inicio = response.indexOf(inicioTag, posicao);

        if (inicio === -1) {
            break;
        }

        const inicioJson = inicio + inicioTag.length;

        let profundidade = 0;
        let dentroString = false;
        let escape = false;
        let fimJson = -1;

        for (let i = inicioJson; i < response.length; i++) {
            const char = response[i];

            if (escape) {
                escape = false;
                continue;
            }

            if (char === "\\") {
                escape = true;
                continue;
            }

            if (char === '"') {
                dentroString = !dentroString;
                continue;
            }

            if (dentroString) {
                continue;
            }

            if (char === "{") {
                profundidade++;
            }

            if (char === "}") {
                profundidade--;

                if (profundidade === 0) {
                    fimJson = i + 1;
                    break;
                }
            }
        }

        if (fimJson === -1) {
            break;
        }

        let dataModel = response.substring(
            inicioJson,
            fimJson
        );

        // Converte entidades HTML para aspas normais
        dataModel = dataModel.replace(/&quot;/g, '"');

        dataModels.push(dataModel);

        posicao = fimJson;
    }

    const pacientes = [];

    for (const dataModel of dataModels) {
        try {
            const paciente = JSON.parse(dataModel);

            pacientes.push(paciente);
        } catch (error) {
            console.error("DataModel:", dataModel);
            console.error("Erro ao converter JSON:", error);
        }
    }

    console.log("Data models encontrados:", dataModels.length);
    console.log("Pacientes encontrados:", pacientes.length);

    return pacientes;
}








// Lê um campo do paciente ignorando diferença de maiúsculas/minúsculas
// (o PEC às vezes devolve "CodUsuario", às vezes "codusuario")
function pegarCampo(obj, nome) {
    if (!obj) return undefined
    if (obj[nome] !== undefined) return obj[nome]
    const chave = Object.keys(obj).find(k => k.toLowerCase() === nome.toLowerCase())
    return chave ? obj[chave] : undefined
}

// Interpreta a resposta do servidor. Retorna { sucesso, mensagem }
function interpretarResposta(resposta) {
    if (resposta === undefined || resposta === null || resposta === "") {
        return { sucesso: true, mensagem: "" }
    }

    try {
        const json = typeof resposta === "string" ? JSON.parse(resposta) : resposta
        const flag = json?.Sucesso ?? json?.sucesso ?? json?.Success ?? json?.success
        const mensagem = json?.Mensagem ?? json?.mensagem ?? json?.Message ?? json?.message ?? ""

        if (flag === false) return { sucesso: false, mensagem: mensagem || "O PEC recusou a operação." }
        return { sucesso: true, mensagem }
    } catch {
        // Resposta em HTML: páginas de erro/login indicam falha
        const texto = String(resposta)
        if (/<title>[^<]*(erro|error|login)/i.test(texto) || /exception/i.test(texto)) {
            return { sucesso: false, mensagem: "O PEC devolveu uma página de erro." }
        }
        return { sucesso: true, mensagem: "" }
    }
}

// Tira UM paciente da fila. Sempre retorna { sucesso, mensagem } (nunca lança erro).
async function tirarDaFila(dadosPacienteNaFila) {
    try {
        const fastSession = await window.electron.getFastMedicSession()

        const url = "/celere.embudasartes/Pep/Fila/EncerrarFila"

        const dados = {
            "atendimento": {
                "CodFcesAtendimento": pegarCampo(dadosPacienteNaFila, "CodFcesAtendimento"),
                "NumAtendimento": pegarCampo(dadosPacienteNaFila, "NumAtendimento"),
                "SeqItemAtendimento": pegarCampo(dadosPacienteNaFila, "SeqItemAtendimento"),
                "CodUsuario": pegarCampo(dadosPacienteNaFila, "CodUsuario"),
                "CodAcaoDestino": pegarCampo(dadosPacienteNaFila, "CodAcaoDestino")
            },
            "motivo": "..........................",
            "codMotivoEncerramento": "1",
            "indSituacao": 1,
            "session": fastSession
        }

        // Se algum identificador estiver faltando, não adianta nem enviar
        const faltando = Object.entries(dados.atendimento)
            .filter(([, valor]) => valor === undefined || valor === null || valor === "")
            .map(([chave]) => chave)

        if (faltando.length > 0) {
            console.error("Paciente sem campos obrigatórios:", faltando, dadosPacienteNaFila)
            return { sucesso: false, mensagem: `Campos ausentes: ${faltando.join(", ")}` }
        }

        const response = await window.electron.simplePostRequest(url, dados)
        return interpretarResposta(response)
    } catch (error) {
        console.error("Erro ao tirar paciente da fila:", error)
        return { sucesso: false, mensagem: error?.message || "Erro desconhecido" }
    }
}

// Quantas requisições ao PEC ficam em andamento ao mesmo tempo ao tirar vários pacientes.
// O endpoint EncerrarFila só aceita UM atendimento por chamada (não existe versão em lote),
// então a "remoção de uma vez" é feita disparando as chamadas em paralelo.
// Para disparar todas de uma só vez, troque por Infinity.
const CONCORRENCIA_REMOCAO = 10
const TENTATIVAS_POR_PACIENTE = 2

// Tira VÁRIOS pacientes de uma fila, em paralelo (CONCORRENCIA_REMOCAO por vez).
// onProgresso(feitos, total) é chamado a cada paciente concluído.
async function tirarTodosDaFila(pacientes, onProgresso, concorrencia = CONCORRENCIA_REMOCAO) {
    const total = pacientes.length
    const falhas = []
    let ok = 0
    let concluidos = 0
    let proximo = 0

    const tirarComRetentativa = async (paciente) => {
        let resultado = { sucesso: false, mensagem: "" }
        for (let tentativa = 0; tentativa < TENTATIVAS_POR_PACIENTE; tentativa++) {
            resultado = await tirarDaFila(paciente)
            if (resultado.sucesso) break
        }
        return resultado
    }

    const trabalhador = async () => {
        while (proximo < total) {
            const paciente = pacientes[proximo++]
            const resultado = await tirarComRetentativa(paciente)

            if (resultado.sucesso) {
                ok++
            } else {
                falhas.push({ paciente, mensagem: resultado.mensagem })
            }

            concluidos++
            onProgresso?.(concluidos, total)
        }
    }

    const qtdTrabalhadores = Math.max(1, Math.min(concorrencia, total))
    await Promise.all(Array.from({ length: qtdTrabalhadores }, trabalhador))

    return { total, ok, falhas }
}

export { getFilasPage, getPacientesFila, tirarDaFila, tirarTodosDaFila }