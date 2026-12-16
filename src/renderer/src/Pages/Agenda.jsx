import "../assets/main.css"
import { useEffect, useRef, useState } from "react"
import { CalendarRange, Search, Eye, LockKeyhole, Square, Play } from "lucide-react"
import HomeButton from "../components/HomeButton"
import { addRegister } from "../../services/dbcursor"

/**
 * AGENDA > Estender bloqueios
 *
 * Fluxo:
 *  1. Lê os bloqueios de um período "modelo" (ex.: segunda a sexta desta semana).
 *  2. Simula a cópia nos dias seguintes, até o fim da agenda criada (ou até uma data escolhida).
 *  3. Aplica os bloqueios.
 *
 * Regra de ouro: NUNCA remove ou altera paciente já agendado. Se a vaga do horário
 * já está ocupada ela é apenas ignorada e o restante dos horários é bloqueado normalmente.
 */

const DIAS_SEMANA = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"]

// na detecção automática do fim da agenda, para depois de X dias úteis seguidos sem nenhuma vaga
const LIMITE_DIAS_VAZIOS = 15
// trava de segurança para a varredura automática
const LIMITE_DIAS_VARREDURA = 400

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// ---------- datas ----------
function paraInput(data) {
    const dia = String(data.getDate()).padStart(2, "0")
    const mes = String(data.getMonth() + 1).padStart(2, "0")
    return `${data.getFullYear()}-${mes}-${dia}`
}

function doInput(texto) {
    const [ano, mes, dia] = texto.split("-").map(Number)
    return new Date(ano, mes - 1, dia)
}

function formatarData(data) {
    const dia = String(data.getDate()).padStart(2, "0")
    const mes = String(data.getMonth() + 1).padStart(2, "0")
    return `${dia}/${mes}/${data.getFullYear()}`
}

function somarDias(data, dias) {
    const nova = new Date(data)
    nova.setDate(nova.getDate() + dias)
    return nova
}

// segunda e sexta da semana corrente
function semanaAtual() {
    const hoje = new Date()
    const segunda = somarDias(hoje, -((hoje.getDay() + 6) % 7))
    return { inicio: segunda, fim: somarDias(segunda, 4) }
}

// ---------- horarios ----------
function normalizar(texto) {
    return (texto || "")
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .toUpperCase()
}

function horaDoHorario(horario) {
    return horario?.hora?.match(/\d{2}:\d{2}/)?.[0] || ""
}

// descarta linhas que não são vagas de verdade (cabeçalho, linha vazia, etc.)
function apenasVagas(linhas) {
    return (linhas || []).filter((linha) => linha?.seqAgenda && horaDoHorario(linha))
}

function situacaoDaVaga(vaga) {
    if (vaga.usuario) return "ocupada"
    if (vaga.tipo) return "bloqueada"
    return "livre"
}

// Chave única por horário dentro do dia. Se houver 2 vagas no mesmo horário, vira "08:00#1", "08:00#2"...
function chavesDoDia(vagas) {
    const contagem = {}
    return vagas.map((vaga) => {
        const hora = horaDoHorario(vaga)
        contagem[hora] = (contagem[hora] || 0) + 1
        return { vaga, hora, chave: `${hora}#${contagem[hora]}` }
    })
}

export default function Agenda() {
    const padrao = semanaAtual()

    const [profissionais, setProfissionais] = useState([])
    const [profissionalSelecionado, setProfissionalSelecionado] = useState("")
    const [dadosFormatados, setDadosFormatados] = useState({})

    const [origemInicio, setOrigemInicio] = useState(paraInput(padrao.inicio))
    const [origemFim, setOrigemFim] = useState(paraInput(padrao.fim))
    const [destinoInicio, setDestinoInicio] = useState(paraInput(somarDias(padrao.fim, 1)))
    const [destinoFim, setDestinoFim] = useState("")
    const [tipoPadrao, setTipoPadrao] = useState("")

    const [opcoesBloqueio, setOpcoesBloqueio] = useState([])
    const [modelo, setModelo] = useState(null)      // { porDiaSemana: {1: [...], ...}, total }
    const [plano, setPlano] = useState(null)        // [{ data, texto, aBloquear, ocupadas, jaBloqueadas, semVaga, semAgenda }]
    const [resultado, setResultado] = useState(null)

    const [fase, setFase] = useState("")            // "", "lendo", "analisando", "aplicando"
    const [progresso, setProgresso] = useState("")
    const [erro, setErro] = useState("")
    const cancelarRef = useRef(false)

    const ocupado = fase !== ""

    useEffect(() => {
        async function carregar() {
            try {
                const lista = await window.electron.consultarProfissionaisComAgendas()
                setProfissionais((lista || []).filter((p) => p.value))
                setDadosFormatados((await window.electron.getDadosFormatados()) || {})
            } catch (e) {
                setErro("Não foi possível carregar os profissionais. Verifique se o login foi feito.")
            }
        }
        carregar()
    }, [])

    // quando troca o profissional, limpa tudo que dependia dele
    function selecionarProfissional(event) {
        setProfissionalSelecionado(event.target.value)
        setModelo(null)
        setPlano(null)
        setResultado(null)
        setOpcoesBloqueio([])
        setErro("")
    }

    function dadosProfissional() {
        const [id, tipoAgenda, cbo] = profissionalSelecionado.split(",")
        const profissional = profissionais.find((p) => p.value === profissionalSelecionado)
        return {
            id,
            tipoAgenda,
            cbo,
            nome: profissional?.texto?.split(" - ")[0]?.trim() || "",
        }
    }

    // ---------- requests ----------
    async function buscarVagas(data) {
        const { id, tipoAgenda, cbo } = dadosProfissional()
        const session = await window.electron.getFastMedicSession()

        const linhas = await window.electron.verificarHorariosDoDia({
            datConsulta: formatarData(data),
            codProfissional: id,
            codSiasusSms: tipoAgenda,
            tipVisualizacao: 1,
            codAcaoOrigem: "0",
            codGrupoEspecialidade: cbo,
            indTeleatendimento: false,
            indMobilidade: false,
            session,
        })

        return apenasVagas(linhas)
    }

    async function buscarOpcoesBloqueio(data) {
        const { id, tipoAgenda, cbo } = dadosProfissional()
        const session = await window.electron.getFastMedicSession()
        const dataISO = new Date(
            `${paraInput(data)}T00:00:00-03:00`
        ).toISOString()

        const opcoes = await window.electron.getOpcoesBloqueio({
            datConsulta: dataISO,
            codProfissional: id,
            codSiasusSms: tipoAgenda,
            tipVisualizacao: 1,
            codAcaoOrigem: "32",
            codGrupoEspecialidade: cbo,
            indTeleatendimento: false,
            session,
        })

        return (opcoes || []).filter((opcao) => opcao.value !== "")
    }

    // ---------- passo 1: ler os bloqueios do período modelo ----------
    async function lerModelo() {
        if (!profissionalSelecionado) {
            setErro("Selecione um profissional.")
            return
        }

        const inicio = doInput(origemInicio)
        const fim = doInput(origemFim)
        const diasOrigem = Math.round((fim - inicio) / 86400000) + 1

        if (diasOrigem < 1) {
            setErro("O fim do período modelo precisa ser igual ou depois do início.")
            return
        }
        if (diasOrigem > 7) {
            setErro("O período modelo pode ter no máximo 7 dias (uma semana), para não repetir o mesmo dia da semana.")
            return
        }

        setErro("")
        setPlano(null)
        setResultado(null)
        setFase("lendo")
        cancelarRef.current = false

        try {
            const opcoes = await buscarOpcoesBloqueio(inicio)
            setOpcoesBloqueio(opcoes)
            if (!tipoPadrao && opcoes.length > 0) setTipoPadrao(String(opcoes[0].value))

            const mapaTipos = {}
            opcoes.forEach((opcao) => { mapaTipos[normalizar(opcao.text)] = opcao })

            const porDiaSemana = {}
            let total = 0

            for (let i = 0; i < diasOrigem; i++) {
                const data = somarDias(inicio, i)
                setProgresso(`Lendo ${formatarData(data)}...`)

                const vagas = await buscarVagas(data)
                const bloqueios = chavesDoDia(vagas)
                    .filter(({ vaga }) => situacaoDaVaga(vaga) === "bloqueada")
                    .map(({ vaga, hora, chave }) => ({
                        chave,
                        hora,
                        texto: vaga.tipo,
                        // se o texto do bloqueio bate com alguma opção, já sabemos o código; senão usa o tipo padrão
                        codTipo: mapaTipos[normalizar(vaga.tipo)]?.value ?? null,
                    }))

                if (bloqueios.length > 0) {
                    porDiaSemana[data.getDay()] = {
                        dataOrigem: formatarData(data),
                        bloqueios,
                    }
                    total += bloqueios.length
                }
                await sleep(50)
            }

            setModelo({ porDiaSemana, total })
            if (total === 0) setErro("Nenhum horário bloqueado foi encontrado no período modelo.")
        } catch (e) {
            console.error(e)
            setErro("Erro ao ler os bloqueios: " + (e?.message || e))
        } finally {
            setFase("")
            setProgresso("")
        }
    }

    // ---------- passo 2: simular a cópia ----------
    async function analisar() {
        if (!modelo || modelo.total === 0) return

        const inicio = doInput(destinoInicio)
        const fimInformado = destinoFim ? doInput(destinoFim) : null

        if (fimInformado && fimInformado < inicio) {
            setErro("A data final precisa ser igual ou depois da data inicial.")
            return
        }

        setErro("")
        setResultado(null)
        setPlano(null)
        setFase("analisando")
        cancelarRef.current = false

        const linhasPlano = []
        const diasSemAgenda = { seguidos: 0 }

        try {
            for (let i = 0; i < LIMITE_DIAS_VARREDURA; i++) {
                if (cancelarRef.current) break

                const data = somarDias(inicio, i)
                if (fimInformado && data > fimInformado) break

                const modeloDoDia = modelo.porDiaSemana[data.getDay()]
                if (!modeloDoDia) continue // esse dia da semana não tem bloqueio no modelo

                setProgresso(`Analisando ${formatarData(data)}...`)

                const vagas = await buscarVagas(data)

                if (vagas.length === 0) {
                    diasSemAgenda.seguidos++
                    linhasPlano.push({ data: formatarData(data), dataISO: paraInput(data), semAgenda: true, aBloquear: [], ocupadas: [], jaBloqueadas: 0, semVaga: [] })
                    // sem data final informada: depois de vários dias úteis sem agenda, considera que a agenda acabou
                    if (!fimInformado && diasSemAgenda.seguidos >= LIMITE_DIAS_VAZIOS) break
                    await sleep(50)
                    continue
                }
                diasSemAgenda.seguidos = 0

                const doDia = chavesDoDia(vagas)
                const porChave = {}
                doDia.forEach((item) => { porChave[item.chave] = item })

                const aBloquear = []
                const ocupadas = []
                const semVaga = []
                let jaBloqueadas = 0

                modeloDoDia.bloqueios.forEach((bloqueio) => {
                    const alvo = porChave[bloqueio.chave]
                    if (!alvo) {
                        semVaga.push(bloqueio.hora)
                        return
                    }
                    const situacao = situacaoDaVaga(alvo.vaga)
                    if (situacao === "ocupada") {
                        // paciente agendado: NÃO mexe, só registra que foi ignorado
                        ocupadas.push({ hora: bloqueio.hora, paciente: alvo.vaga.usuario })
                    } else if (situacao === "bloqueada") {
                        jaBloqueadas++
                    } else {
                        aBloquear.push({
                            hora: bloqueio.hora,
                            texto: bloqueio.texto,
                            codTipo: bloqueio.codTipo,
                            seqAgenda: alvo.vaga.seqAgenda,
                            codParametroAgenda: alvo.vaga.codParametroAgenda,
                        })
                    }
                })

                linhasPlano.push({ data: formatarData(data), dataISO: paraInput(data), semAgenda: false, aBloquear, ocupadas, jaBloqueadas, semVaga })
                await sleep(50)
            }

            // tira os dias vazios do final (depois do último dia com agenda) para a lista não ficar enorme
            while (linhasPlano.length > 0 && linhasPlano[linhasPlano.length - 1].semAgenda) linhasPlano.pop()

            setPlano(linhasPlano)
            if (cancelarRef.current) setErro("Análise interrompida. O resultado abaixo é parcial.")
            else if (linhasPlano.length === 0) setErro("Nenhuma agenda encontrada no período informado.")
        } catch (e) {
            console.error(e)
            setErro("Erro ao analisar a agenda: " + (e?.message || e))
        } finally {
            setFase("")
            setProgresso("")
        }
    }

    // ---------- passo 3: aplicar ----------
    async function aplicar() {
        if (!plano) return

        // vagas cujo tipo de bloqueio não foi reconhecido usam o tipo padrão escolhido
        const semTipo = plano.some((dia) => dia.aBloquear.some((v) => v.codTipo == null))
        if (semTipo && !tipoPadrao) {
            setErro("Escolha o tipo de bloqueio padrão.")
            return
        }

        const totalVagas = plano.reduce((soma, dia) => soma + dia.aBloquear.length, 0)
        if (totalVagas === 0) {
            setErro("Não há vagas livres para bloquear.")
            return
        }

        const confirmar = window.confirm(
            `Bloquear ${totalVagas} horário(s) em ${plano.filter((d) => d.aBloquear.length > 0).length} dia(s)?\n\n` +
            "Pacientes já agendados NÃO serão removidos: esses horários são ignorados."
        )
        if (!confirmar) return

        setErro("")
        setFase("aplicando")
        cancelarRef.current = false

        const relatorio = { bloqueados: 0, falhas: [], dias: 0, interrompido: false }
        const { nome: nomeProfissional } = dadosProfissional()

        try {
            for (const dia of plano) {
                if (dia.aBloquear.length === 0) continue
                if (cancelarRef.current) {
                    relatorio.interrompido = true
                    break
                }

                setProgresso(`Bloqueando ${dia.data}...`)
                const ano = Number(dia.dataISO.slice(0, 4))

                const corpo = dia.aBloquear.map((vaga) => ({
                    CodParametroAgenda: vaga.codParametroAgenda,
                    SeqAgenda: vaga.seqAgenda,
                    NumAnoCompetencia: ano,
                    CodTipoAgendamento: vaga.codTipo ?? tipoPadrao,
                }))

                let resposta = await window.electron.bloqueioADMLote(corpo)

                // se o lote falhou, tenta uma a uma para saber exatamente quais deram problema
                if (!resposta?.ok && corpo.length > 1) {
                    for (const item of corpo) {
                        await window.electron.bloqueioADMLote([item])
                        await sleep(30)
                    }
                    resposta = { ok: true }
                }

                // confere no sistema se os horários realmente ficaram bloqueados
                const vagasDepois = await buscarVagas(doInput(dia.dataISO))
                const porSeq = {}
                vagasDepois.forEach((v) => { porSeq[String(v.seqAgenda)] = v })

                let bloqueadosNoDia = 0
                dia.aBloquear.forEach((vaga) => {
                    const atual = porSeq[String(vaga.seqAgenda)]
                    if (atual && situacaoDaVaga(atual) === "bloqueada") {
                        bloqueadosNoDia++
                    } else {
                        relatorio.falhas.push({ data: dia.data, hora: vaga.hora })
                    }
                })

                relatorio.bloqueados += bloqueadosNoDia
                if (bloqueadosNoDia > 0) {
                    relatorio.dias++
                    // um registro por dia (e não por vaga) para não lotar o log
                    try {
                        await addRegister(
                            dadosFormatados?.unidade,
                            dadosFormatados?.nome,
                            nomeProfissional,
                            "Bloqueio",
                            `Extensão de bloqueios em ${dia.data}: ${bloqueadosNoDia} horário(s)`,
                            `${dia.aBloquear[0].hora} - ${dia.aBloquear[dia.aBloquear.length - 1].hora}`
                        )
                    } catch (e) {
                        console.error("Falha ao registrar log:", e)
                    }
                }

                await sleep(80)
            }

            setResultado(relatorio)
        } catch (e) {
            console.error(e)
            setErro("Erro ao aplicar os bloqueios: " + (e?.message || e))
            setResultado(relatorio)
        } finally {
            setFase("")
            setProgresso("")
        }
    }

    // ---------- totais ----------
    const totais = (plano || []).reduce(
        (soma, dia) => ({
            bloquear: soma.bloquear + dia.aBloquear.length,
            ocupadas: soma.ocupadas + dia.ocupadas.length,
            jaBloqueadas: soma.jaBloqueadas + dia.jaBloqueadas,
            dias: soma.dias + (dia.aBloquear.length > 0 ? 1 : 0),
        }),
        { bloquear: 0, ocupadas: 0, jaBloqueadas: 0, dias: 0 }
    )

    const diasModelo = Object.keys(modelo?.porDiaSemana || {})
        .map(Number)
        .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))

    const precisaTipoPadrao = (plano || []).some((dia) => dia.aBloquear.some((v) => v.codTipo == null))

    return (
        <div className="container" style={{ justifyContent: "flex-start", paddingTop: 80 }}>
            <HomeButton />

            <div className="configs extBloqueios">
                <h1><CalendarRange size={20} style={{ verticalAlign: "-3px", marginRight: 8 }} />Estender bloqueios da agenda</h1>
                <p className="extAjuda">
                    Bloqueie os horários em uma semana modelo e copie esses mesmos bloqueios para o restante da agenda do profissional.
                    Pacientes já agendados <strong>não são removidos</strong>: aquele horário é ignorado e os demais continuam sendo bloqueados.
                </p>

                {/* PASSO 1 */}
                <section className="extPasso">
                    <h2><span>1</span> Profissional e semana modelo</h2>

                    <select value={profissionalSelecionado} onChange={selecionarProfissional} className="selectProfissional" disabled={ocupado}>
                        <option value="">SELECIONE O PROFISSIONAL</option>
                        {profissionais.map((profissional) => (
                            <option key={profissional.value} value={profissional.value}>
                                {profissional.texto}
                            </option>
                        ))}
                    </select>

                    <div className="extLinha">
                        <label>
                            <small>Modelo: de</small>
                            <input type="date" className="inputData" value={origemInicio} disabled={ocupado}
                                onChange={(e) => { setOrigemInicio(e.target.value); setModelo(null); setPlano(null) }} />
                        </label>
                        <label>
                            <small>até</small>
                            <input type="date" className="inputData" value={origemFim} disabled={ocupado}
                                onChange={(e) => { setOrigemFim(e.target.value); setModelo(null); setPlano(null) }} />
                        </label>
                        <button type="button" className="buttonSecondary" disabled={ocupado || !profissionalSelecionado} onClick={lerModelo}>
                            <Search size={16} /> Ler bloqueios
                        </button>
                    </div>
                    <p className="extDica">Por padrão: segunda a sexta da semana atual. Faça os bloqueios em Agendar consultas e depois leia aqui.</p>

                    {modelo && modelo.total > 0 && (
                        <div className="extModelo">
                            {diasModelo.map((diaSemana) => {
                                const { dataOrigem, bloqueios } = modelo.porDiaSemana[diaSemana]
                                return (
                                    <div className="extModeloDia" key={diaSemana}>
                                        <strong>{DIAS_SEMANA[diaSemana]} <small>({dataOrigem})</small></strong>
                                        <div className="extChips">
                                            {bloqueios.map((b) => (
                                                <span className="extChip" key={b.chave} title={b.texto}>{b.hora}</span>
                                            ))}
                                        </div>
                                    </div>
                                )
                            })}
                        </div>
                    )}
                </section>

                {/* PASSO 2 */}
                <section className={`extPasso ${modelo && modelo.total > 0 ? "" : "extDesativado"}`}>
                    <h2><span>2</span> Período para estender</h2>

                    <div className="extLinha">
                        <label>
                            <small>A partir de</small>
                            <input type="date" className="inputData" value={destinoInicio} disabled={ocupado}
                                onChange={(e) => { setDestinoInicio(e.target.value); setPlano(null) }} />
                        </label>
                        <label>
                            <small>Até (vazio = fim da agenda)</small>
                            <input type="date" className="inputData" value={destinoFim} disabled={ocupado}
                                onChange={(e) => { setDestinoFim(e.target.value); setPlano(null) }} />
                        </label>
                        <button type="button" className="buttonSecondary" disabled={ocupado || !modelo || modelo.total === 0} onClick={analisar}>
                            <Eye size={16} /> Simular
                        </button>
                    </div>
                    <p className="extDica">
                        Sem data final, o sistema segue dia a dia até encontrar {LIMITE_DIAS_VAZIOS} dias úteis seguidos sem agenda.
                        A simulação não altera nada.
                    </p>
                </section>

                {/* ANDAMENTO */}
                {ocupado && (
                    <div className="extProgresso">
                        <span>{progresso || "Processando..."}</span>
                        <button type="button" className="buttonDanger" onClick={() => { cancelarRef.current = true }}>
                            <Square size={14} /> Parar
                        </button>
                    </div>
                )}

                {erro && <div className="extErro">{erro}</div>}

                {/* PASSO 3 */}
                {plano && plano.length > 0 && (
                    <section className="extPasso">
                        <h2><span>3</span> Conferir e aplicar</h2>

                        <div className="extResumo">
                            <div><strong>{totais.bloquear}</strong><small>horários a bloquear</small></div>
                            <div><strong>{totais.dias}</strong><small>dias afetados</small></div>
                            <div className="aviso"><strong>{totais.ocupadas}</strong><small>com paciente (ignorados)</small></div>
                            <div><strong>{totais.jaBloqueadas}</strong><small>já estavam bloqueados</small></div>
                        </div>

                        {precisaTipoPadrao && (
                            <label className="extTipo">
                                <small>Alguns bloqueios do modelo têm um tipo que não foi reconhecido. Usar este tipo nesses casos:</small>
                                <select value={tipoPadrao} onChange={(e) => setTipoPadrao(e.target.value)} disabled={ocupado}>
                                    {opcoesBloqueio.map((opcao) => (
                                        <option key={opcao.value} value={opcao.value}>{opcao.text}</option>
                                    ))}
                                </select>
                            </label>
                        )}

                        <div className="extTabela">
                            {plano.map((dia) => (
                                <div className={`extDia ${dia.semAgenda ? "semAgenda" : ""}`} key={dia.dataISO}>
                                    <strong>{dia.data} <small>{DIAS_SEMANA[doInput(dia.dataISO).getDay()]}</small></strong>
                                    {dia.semAgenda ? (
                                        <span>sem agenda</span>
                                    ) : (
                                        <span>
                                            {dia.aBloquear.length} a bloquear
                                            {dia.ocupadas.length > 0 && (
                                                <em className="extOcupadas" title={dia.ocupadas.map((o) => `${o.hora} - ${o.paciente}`).join("\n")}>
                                                    {" · "}{dia.ocupadas.length} com paciente ({dia.ocupadas.map((o) => o.hora).join(", ")})
                                                </em>
                                            )}
                                            {dia.jaBloqueadas > 0 && ` · ${dia.jaBloqueadas} já bloqueado(s)`}
                                            {dia.semVaga.length > 0 && ` · ${dia.semVaga.length} sem vaga nesse horário`}
                                        </span>
                                    )}
                                </div>
                            ))}
                        </div>

                        <button type="button" className="extAplicar" disabled={ocupado || totais.bloquear === 0} onClick={aplicar}>
                            <Play size={16} /> <LockKeyhole size={16} /> Aplicar {totais.bloquear} bloqueio(s)
                        </button>
                    </section>
                )}

                {/* RESULTADO */}
                {resultado && (
                    <section className="extPasso extResultado">
                        <h2>Resultado</h2>
                        <p>
                            <strong>{resultado.bloqueados}</strong> horário(s) bloqueado(s) em {resultado.dias} dia(s).
                            {resultado.interrompido && " Execução interrompida antes do fim."}
                        </p>
                        {resultado.falhas.length > 0 && (
                            <div className="extFalhas">
                                <p>Não foi possível confirmar o bloqueio de {resultado.falhas.length} horário(s):</p>
                                <ul>
                                    {resultado.falhas.slice(0, 60).map((falha, i) => (
                                        <li key={`${falha.data}-${falha.hora}-${i}`}>{falha.data} · {falha.hora}</li>
                                    ))}
                                </ul>
                                {resultado.falhas.length > 60 && <p>... e mais {resultado.falhas.length - 60}.</p>}
                                <p>Rode "Simular" novamente: só o que ficou faltando será bloqueado.</p>
                            </div>
                        )}
                    </section>
                )}
            </div>
        </div>
    )
}
