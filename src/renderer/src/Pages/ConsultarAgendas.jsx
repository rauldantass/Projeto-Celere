import { data, useNavigate } from "react-router-dom"
import "../assets/main.css"
import { memo, useEffect, useRef, useState } from 'react'
import casinha from "../assets/home.png"
import HomeButton from "../components/HomeButton"
import DatePicker from "react-datepicker"
import 'react-datepicker/dist/react-datepicker.css'
import { AnimatePresence, motion } from "motion/react"
import { Lock, SaveAll, Trash2, UserSearch, LockKeyhole } from "lucide-react"
import ResultadosPesquisaModal from "../components/ResultadoPesquisaModal/ResultadosPesquisaModal"
import { addRegister } from "../../services/dbcursor"
import * as cadastroControler from "../../services/cadastroControler"
import SwitchMUI from "../components/SwitchMUI"

const HorarioAgenda = memo(function HorarioAgenda({
    horario,
    cns,
    isInputAtivo,
    opcoesBloqueio,
    setInputAtivo,
    setCnsParaAgendar,
    bloqueioRef,
    deletarRef,
    agendarRef,
    atualizarRef,
    compacto,
}) {
    return (
        <motion.div
            className="horarioBlock"
            initial={{ opacity: 0, x: 80 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.3 }}
        >
            <div className="horarioHeader" style={{}}>
                <p id="horaConsulta" style={{ margin: 2 }}>{horario.hora}</p>

                {horario.usuario ? (
                    <p className="titulosBranco">{horario.usuario}</p>
                ) : horario.tipo ? (
                    <p className="vagaBloqueada">Vaga bloqueada</p>
                ) : (
                    <>
                        <input
                            value={cns}
                            onFocus={() => setInputAtivo(horario.seqAgenda)}
                            onBlur={() => { setTimeout(() => setInputAtivo(null), 100) }}
                            onChange={(event) => {
                                setCnsParaAgendar((prev) => ({
                                    ...prev,
                                    [horario.seqAgenda]: event.target.value,
                                }))
                            }}
                        />

                        <div className="bloqueio">
                            <label className="lockButton">
                                <LockKeyhole size={18} />
                                <select
                                    onChange={(event) => bloqueioRef.current(
                                        horario.codParametroAgenda,
                                        horario.seqAgenda,
                                        event.target.value,
                                        horario.hora
                                    )}
                                >
                                    {opcoesBloqueio.map((bloqueio) => (
                                        <option key={bloqueio.value} value={bloqueio.value}>
                                            {bloqueio.text}
                                        </option>
                                    ))}
                                </select>
                            </label>
                        </div>
                    </>
                )}

                <button
                    className="buttonDelete"
                    onClick={() => deletarRef.current(
                        horario.codParametroAgenda,
                        horario.seqAgenda
                    )}
                >
                    <Trash2 size={50} />
                </button>
            </div>

            {
                !compacto &&
                <div className="horarioInfo">
                    <p><strong>Tipo:</strong> {horario.tipo || "—"}</p>
                    <p><strong>Observação:</strong> {horario.observacao || "—"}</p>
                </div>
            }

            {cns && !horario.usuario && isInputAtivo && (
                <AnimatePresence>
                    <ResultadosPesquisaModal
                        busca={cns}
                        seqAgenda={horario.seqAgenda}
                        codParametroAgenda={horario.codParametroAgenda}
                        agendar={agendarRef.current}
                        horaAgendado={horario.hora}
                        refresh={atualizarRef.current}
                    />
                </AnimatePresence>
            )}
        </motion.div>
    )
})

export default function ConsultarAgendas() {
    const navigate = useNavigate()
    const [profissionais, setProfissionais] = useState([]);
    const [profissionalSelecionado, setProfissionalSelecionado] = useState("");
    const [profissionalId, setProfissionalId] = useState("");
    const [tipoAgenda, setTipoAgenda] = useState("");
    const [compacto, setCompacto] = useState(false);
    const [idCBOProfissional, setIdCBOProfissional] = useState("");
    const [horarios, setHorarios] = useState();
    const [FAST_SessionId, setFAST_SessionId] = useState("")
    const [data_selecionada, setData_selecionada] = useState(formatarData(new Date()))
    const [cidadaoID, setCidadaoID] = useState("")
    const [cnsParaAgendar, setCnsParaAgendar] = useState({})
    const [errosAgendamento, setErrosAgendamento] = useState({})
    const [inputAtivo, setInputAtivo] = useState(null)
    const [opcoesBloqueio , setOpcoesBloqueio] = useState([])
    const [idBloqueio, setIdBloqueio] = useState(10)
    const [dadosFormatados, setDadosFormatados] = useState({})
    const [nomeArquivoPdf, setNomeArquivoPdf] = useState("")
    const [profissionaisDuplicados, setProfissionaisDuplicados] = useState([])
    const [respostaCadastro, setRespostaCadastro] = useState("")
    const bloqueioRef = useRef(null)
    const deletarRef = useRef(null)
    const agendarRef = useRef(null)
    const atualizarRef = useRef(null)
    const [lote, setLote] = useState({ ativo: false, atual: "", total: 0, resultados: [] })
    const inputPdfRef = useRef(null)
    const inputLoteRef = useRef(null)
    const resolverEscolhaProfissionalRef = useRef(null)
    
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

    function formatarData(data) {
        const dia = String(data.getDate()).padStart(2, "0")
        const mes = String(data.getMonth() + 1).padStart(2, "0")
        return `${dia}/${mes}/${data.getFullYear()}`
    }

    function normalizarNome(nome) {
        return nome
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .replace(/\s+/g, " ")
            .trim()
            .toUpperCase()
    }

    function horaDoHorario(horario) {
        return horario?.hora?.match(/\d{2}:\d{2}/)?.[0] || ""
    }

    function escolherProfissionalDuplicado(opcoes) {
        return new Promise((resolve) => {
            resolverEscolhaProfissionalRef.current = resolve
            setProfissionaisDuplicados(opcoes)
        })
    }

    function resolverEscolhaProfissional(profissional) {
        resolverEscolhaProfissionalRef.current?.(profissional)
        resolverEscolhaProfissionalRef.current = null
        setProfissionaisDuplicados([])
    }

    function extrairDadosPdf(texto) {
        const textoPdf = texto.replace(/\r/g, "")
        const data = textoPdf.match(/Data:\s*(\d{2}\/\d{2}\/\d{4})/i)?.[1]
        const profissional = textoPdf
            .match(/Profissional:\s*([^\n]+)/i)?.[1]
            ?.split(" - ")[0]
            .trim()
        const cnsPorHorario = {}
        const blocos = textoPdf.matchAll(
            /(?:^|\n)\s*(\d{2}:\d{2})(?:\s+|\n)[\s\S]*?(?=\n\s*\d{2}:\d{2}\s|$)/g
        )

        for (const bloco of blocos) {
            const cns = bloco[0].match(/CNS:\s*(\d{15})/i)?.[1]
                || (bloco[0].match(/CNS:\s*N[aã]o informado/i) ? "Não informado" : null)
            if (cns) cnsPorHorario[bloco[1]] = cns
        }

        return { data, profissional, cnsPorHorario }
    }

    const importarPdf = async (event) => {
        const file = event.target.files[0]
        event.target.value = ""
        if (!file) return

        setNomeArquivoPdf(file.name)
        setHorarios([])
        setCnsParaAgendar({})
        setErrosAgendamento({})

        try {
            const arrayBuffer = await file.arrayBuffer()
            const resultado = await window.electron.extrairTextoPdf(new Uint8Array(arrayBuffer))

            if (!resultado?.sucesso) {
                throw new Error(resultado?.erro || "Não foi possível extrair o texto do PDF.")
            }


            const dadosPdf = extrairDadosPdf(resultado.texto)
            if (!dadosPdf.data || !dadosPdf.profissional) {
                throw new Error("Não foi possível identificar a data e o profissional no PDF.")
            }

            const profissionaisEncontrados = profissionais.filter((profissional) => {
                const nomeSelect = profissional.texto.split(" - ")[0]
                return normalizarNome(nomeSelect) === normalizarNome(dadosPdf.profissional)
            })

            if (profissionaisEncontrados.length === 0) {
                throw new Error(`O profissional "${dadosPdf.profissional}" não foi encontrado no select.`)
            }

            const profissionalEncontrado = profissionaisEncontrados.length === 1
                ? profissionaisEncontrados[0]
                : await escolherProfissionalDuplicado(profissionaisEncontrados)

            if (!profissionalEncontrado) {
                return
            }

            setData_selecionada(dadosPdf.data)
            const [id, tipo, cbo] = profissionalEncontrado.value.split(",")
            setProfissionalId(id)
            setTipoAgenda(tipo)
            setIdCBOProfissional(cbo)
            setProfissionalSelecionado(profissionalEncontrado.value)

            const session = await window.electron.getFastMedicSession()
            const resposta = await window.electron.verificarHorariosDoDia({
                datConsulta: dadosPdf.data,
                codProfissional: id,
                codSiasusSms: tipo,
                tipVisualizacao: 1,
                codAcaoOrigem: "0",
                codGrupoEspecialidade: cbo,
                indTeleatendimento: false,
                indMobilidade: false,
                session
            })

            const cnsPorSeqAgenda = {}
            const errosPorSeqAgenda = {}
            resposta.forEach((horario) => {
                const cns = dadosPdf.cnsPorHorario[horaDoHorario(horario)]
                if (cns === "Não informado") {
                    errosPorSeqAgenda[horario.seqAgenda] = cns
                } else if (cns) {
                    cnsPorSeqAgenda[horario.seqAgenda] = cns
                }
            })

            setCnsParaAgendar(cnsPorSeqAgenda)
            setErrosAgendamento(errosPorSeqAgenda)
            setHorarios(resposta)
        } catch (error) {
            alert(error.message)
        }
    }



    // ---------- IMPORTAÇÃO EM LOTE (vários PDFs / vários dias) ----------

    // Processa um único PDF do lote: lê data/profissional, busca os horários e agenda todos os CNSs.
    // Usa apenas parâmetros explícitos (não depende do estado da tela), pois roda em sequência.
    const processarPdfDoLote = async (file, session, escolhasProfissionais) => {
        const resultado = {
            arquivo: file.name,
            data: "",
            profissional: "",
            status: "erro",
            mensagem: "",
            agendados: 0,
            pulados: 0,
            falhas: [],
        }

        try {
            const arrayBuffer = await file.arrayBuffer()
            const extraido = await window.electron.extrairTextoPdf(new Uint8Array(arrayBuffer))

            if (!extraido?.sucesso) {
                throw new Error(extraido?.erro || "Não foi possível extrair o texto do PDF.")
            }

            const dadosPdf = extrairDadosPdf(extraido.texto)
            if (!dadosPdf.data || !dadosPdf.profissional) {
                throw new Error("Não foi possível identificar a data e o profissional no PDF.")
            }
            resultado.data = dadosPdf.data
            resultado.profissional = dadosPdf.profissional

            const chaveNome = normalizarNome(dadosPdf.profissional)
            const encontrados = profissionais.filter((profissional) => (
                normalizarNome(profissional.texto.split(" - ")[0]) === chaveNome
            ))

            if (encontrados.length === 0) {
                throw new Error(`O profissional "${dadosPdf.profissional}" não foi encontrado no select.`)
            }

            // se há agendas com o mesmo nome, pergunta uma vez e reaproveita a escolha nos próximos PDFs
            let profissionalEncontrado = encontrados[0]
            if (encontrados.length > 1) {
                if (!(chaveNome in escolhasProfissionais)) {
                    escolhasProfissionais[chaveNome] = await escolherProfissionalDuplicado(encontrados)
                }
                profissionalEncontrado = escolhasProfissionais[chaveNome]
            }

            if (!profissionalEncontrado) {
                resultado.status = "cancelado"
                resultado.mensagem = "Importação cancelada pelo usuário."
                return resultado
            }

            const [id, tipo, cbo] = profissionalEncontrado.value.split(",")
            const nomeProfissionalAgenda = profissionalEncontrado.texto.split(" - ")[0].trim()

            const horariosDoDia = await window.electron.verificarHorariosDoDia({
                datConsulta: dadosPdf.data,
                codProfissional: id,
                codSiasusSms: tipo,
                tipVisualizacao: 1,
                codAcaoOrigem: "0",
                codGrupoEspecialidade: cbo,
                indTeleatendimento: false,
                indMobilidade: false,
                session,
            })

            if (!Array.isArray(horariosDoDia)) {
                throw new Error("Não foi possível consultar os horários desse dia.")
            }

            const horasNaAgenda = new Set(horariosDoDia.map((horario) => horaDoHorario(horario)))
            for (const [hora, cns] of Object.entries(dadosPdf.cnsPorHorario)) {
                if (!horasNaAgenda.has(hora)) {
                    resultado.falhas.push({ hora, cns, motivo: "Horário não existe na agenda" })
                }
            }

            for (const horario of horariosDoDia) {
                const hora = horaDoHorario(horario)
                const cns = dadosPdf.cnsPorHorario[hora]
                if (!cns) continue

                if (horario.usuario && horario.usuario.trim() !== "") {
                    resultado.pulados++
                    continue
                }
                if (horario.tipo) {
                    resultado.falhas.push({ hora, cns, motivo: "Vaga bloqueada" })
                    continue
                }
                if (cns === "Não informado") {
                    resultado.falhas.push({ hora, cns, motivo: "CNS não informado no PDF" })
                    continue
                }

                try {
                    const usuario = await window.electron.getUserIDByCNS({
                        numeroCartaoSaude: cns,
                        tipoPesquisa: 0,
                        session,
                    })

                    if (!usuario || usuario === "[]" || !usuario.CodUsuario) {
                        resultado.falhas.push({ hora, cns, motivo: "CNS não cadastrado" })
                        continue
                    }

                    const resposta = await window.electron.agendarUsuarioPorCPFouCNS({
                        "codUsuario": usuario.CodUsuario,
                        "situacaoUsuario": 0,
                        "codSiasusSms": tipo,
                        "codTipoAgendamento": "2",
                        "codParametroAgenda": horario.codParametroAgenda,
                        "numAtendimento": "0",
                        "seqAgenda": horario.seqAgenda,
                        "seqItemAtendimento": "",
                        "dataSelecionada": dadosPdf.data,
                        "codAcaoOrigem": "33",
                        "indEncaixe": "False",
                        "indPriorizar": "false",
                        "situacaoAgenda": 1,
                        "codProfissional": id,
                        "telaOrigem": "",
                        "indAgendamentoInterconsulta": "False",
                        "codTeleAtendimento": null,
                        "listaProcedimentosAgendados": [],
                        "dscOrientacao": "",
                        "dscObsAgendamento": "",
                        "session": session,
                    })

                    if (resposta?.sucesso) {
                        resultado.agendados++
                        addRegister(
                            dadosFormatados.unidade,
                            dadosFormatados?.nome,
                            nomeProfissionalAgenda,
                            "Agendamento",
                            usuario.NomUsuario,
                            horario.hora
                        )
                    } else {
                        resultado.falhas.push({ hora, cns, motivo: "A agenda recusou o agendamento" })
                    }
                } catch (erroHorario) {
                    resultado.falhas.push({ hora, cns, motivo: erroHorario.message || "Erro ao agendar" })
                }

                await sleep(10)
            }

            resultado.status = resultado.falhas.length > 0 ? "parcial" : "ok"
        } catch (error) {
            resultado.status = "erro"
            resultado.mensagem = error.message || "Erro ao processar o PDF."
        }

        return resultado
    }

    const importarVariosPdfs = async (event) => {
        const arquivos = Array.from(event.target.files || [])
        event.target.value = ""
        if (arquivos.length === 0 || lote.ativo) return

        const resultados = []
        const escolhasProfissionais = {}
        setLote({ ativo: true, atual: "", total: arquivos.length, resultados: [] })

        try {
            const session = await window.electron.getFastMedicSession()

            for (let i = 0; i < arquivos.length; i++) {
                const arquivo = arquivos[i]
                setLote((prev) => ({ ...prev, atual: `${i + 1}/${arquivos.length} - ${arquivo.name}` }))
                const resultado = await processarPdfDoLote(arquivo, session, escolhasProfissionais)
                resultados.push(resultado)
                setLote((prev) => ({ ...prev, resultados: [...resultados] }))
            }
        } finally {
            setLote((prev) => ({ ...prev, ativo: false, atual: "" }))
        }
    }

    const salvar = async () => {
        setErrosAgendamento({})

    for (const horario of horarios) {

        // pula horários que já possuem usuário
        if (horario.usuario && horario.usuario.trim() !== "") {
            console.log("Pulando vaga já ocupada:", horario.hora, horario.usuario);
            continue;
        }

        const cns = cnsParaAgendar[horario.seqAgenda];

        // pula se não tiver CNS digitado
        if (!cns) {
            continue;
        }

        console.log("Agendando agora: " + horario.hora, cns);

        await agendarUsuarioPorCPFouCNS(
            cns,
            horario.seqAgenda,
            horario.codParametroAgenda,
            undefined,
            horario.hora
        );

        await sleep(10);
    }


    await verificarHorariosDoDia()
    console.log(errosAgendamento)
};

    const agendarUsuarioPorCPFouCNS = async (documento, seqAgenda, codParametroAgenda, directID, horaAgendado) => {

        console.log(horaAgendado)
        const IDCidadao = directID ? undefined : await getUserIDByCNS(documento)
        await getDadosLogin()

        const dados = {
            "codUsuario": directID || IDCidadao,  //ID do cidadao pra ser agendado
            "situacaoUsuario": 0,
            "codSiasusSms": tipoAgenda,  //codigo do tipo da agenda (clinica medica, odonto, etc)
            "codTipoAgendamento": "2",  // qual tipo de agendamento  2 = Eletiva Pre agendada
            "codParametroAgenda": codParametroAgenda,  // alguma coisa sobre agendas separadas com bloqueios
            "numAtendimento": "0",
            "seqAgenda": seqAgenda,  //Indice de qual vaga agendar
            "seqItemAtendimento": "",
            "dataSelecionada": data_selecionada,  // dia
            "codAcaoOrigem": "33",  
            "indEncaixe": "False",
            "indPriorizar": "false",
            "situacaoAgenda": 1,  // as vezes muda 
            "codProfissional": profissionalId,  // ID Do profissional dono da aegnda
            "telaOrigem": "",
            "indAgendamentoInterconsulta": "False",
            "codTeleAtendimento": null,
            "listaProcedimentosAgendados": [],
            "dscOrientacao": "",
            "dscObsAgendamento": "",
            "session":FAST_SessionId
        }

        if (IDCidadao == undefined && !directID) {
            console.log("Erro ao agendar, CNS Nao cadastrado")
            setErrosAgendamento((prev) => ({
                ...prev,
                [seqAgenda]: documento,
            }))
            return;
        }

        const response = await window.electron.agendarUsuarioPorCPFouCNS(dados)

        if (response.sucesso) {
            setErrosAgendamento((prev) => {
                const errosAtualizados = { ...prev }
                delete errosAtualizados[seqAgenda]
                return errosAtualizados
            })


            console.log("Agendado com sucesso, Adicionado ao log")
            //log
            const nomeProfissionalDonoDaAgenda = profissionais.find(agenda => agenda.value.split(",")[0] == profissionalId).texto.split(" - ")[0].trim()
            addRegister(
                dadosFormatados.unidade,
                dadosFormatados?.nome, 
                nomeProfissionalDonoDaAgenda, 
                "Agendamento", 
                await getNomePorDocumento(documento),
                horaAgendado
            )
        } else if (documento) {
            setErrosAgendamento((prev) => ({
                ...prev,
                [seqAgenda]: documento,
            }))
        }

    }


    const deletarAgendamentoUsuario = async (codParametroAgenda, seqAgendaDelete) => {

        await getDadosLogin()

        //pega a lista de quem pode ser deletado no dia
        const agendaCompletaParaDeletar = await getListaComHorariosParaDeletar()
        console.log("agendaCompletaParaDeletar", agendaCompletaParaDeletar)

        const objetoToDelete = await agendaCompletaParaDeletar.find(obj => {
            return obj.SeqAgenda == seqAgendaDelete && 
            obj.CodParametroAgenda == codParametroAgenda
        })
        console.log("obj pra deletar",objetoToDelete)

        const horaDoAgendamento = objetoToDelete.HoraConsulta
        // console.log(agendaCompletaParaDeletar)


        //MONTA A DATA EM FORMATO ISO, JA QUE O END POINT PEDE
        const [dia, mes, ano] = data_selecionada.split("/");
        const dataISO = new Date(
        `${ano}-${mes}-${dia}T00:00:00-03:00`
        ).toISOString();
        console.log(dataISO);

        const dados = {
            "codProfissional":profissionalId,
            "codTipoCancelamentoAgendamento":4,  /// 4 = outros
            "dataOrigem":dataISO,
            "listaAgendamento":[
                objetoToDelete
            ],
            "session":FAST_SessionId
        }

        const deletarHorario = await window.electron.deletarHorario(dados)

        //log
        const nomeProfissionalDonoDaAgenda = profissionais.find(agenda => agenda.value.split(",")[0] == profissionalId).texto.split(" - ")[0].trim()
        addRegister(dadosFormatados.unidade, 
            dadosFormatados?.nome, 
            nomeProfissionalDonoDaAgenda, 
            "Cancelamento", 
            objetoToDelete.NomUsuario, 
            horaDoAgendamento
        )
        console.log(dadosFormatados.unidade, 
            dadosFormatados?.nome, 
            nomeProfissionalDonoDaAgenda, 
            "Cancelamento", 
            objetoToDelete.NomUsuario, 
            horaDoAgendamento
        )

        
        await verificarHorariosDoDia()
    }

    // faz request no end point que retorna os usuarios que podem ser deletados
    const getListaComHorariosParaDeletar = async () => {

        await getDadosLogin()
        
        const dados = {
            "codProfissional":profissionalId,
            "codSiasusSms":tipoAgenda,
            "dataSelecionada":data_selecionada,
            "tipVisualizacao":1,
            "indTeleatendimento":false,
            "indMobilidade":false,
            "session":FAST_SessionId
        }
        
        const response = await window.electron.getListaComHorariosParaDeletar(dados)
        return response
    }

    //GET USER BY CNS OU CPF
    const getUserIDByCNS = async (documento) => {
        const dados = {
            "numeroCartaoSaude":documento,
            "tipoPesquisa":0,
            "session":FAST_SessionId
        }
        
        const response = await window.electron.getUserIDByCNS(dados)
        
        if (response == "[]") {
            console.log("cns = []")
            return "[]"
        } else {
            return response?.CodUsuario
        }
    }
    






    //get nome do paciente
    const getNomePorDocumento = async (documento) => {
        const dados = {
            "numeroCartaoSaude":documento,
            "tipoPesquisa":0,
            "session":FAST_SessionId
        }
        
        const response = await window.electron.getUserIDByCNS(dados)
        
        if (response == "[]") {
            console.log("cns = []")
            return "[]"
        } else {
            return response?.NomUsuario
        }
    }









    
    const getDadosLogin = async () => {
        const FAST_SessionId = await window.electron.getFastMedicSession()
        setFAST_SessionId(FAST_SessionId)
    }
    
    function getFastMedicSession() {
        window.electron.getFastMedicSession()
    }
    
    const consultarProfissionaisComAgendas = async () => {
        const dados = await window.electron.consultarProfissionaisComAgendas()
        setProfissionais(dados)
    }


    //GET OPCOES BLOQUEIO 
    const getOpcoesBloqueio = async () => {

        //MONTA A DATA EM FORMATO ISO, JA QUE O END POINT PEDE
        const [dia, mes, ano] = data_selecionada.split("/");
        const dataISO = new Date(
        `${ano}-${mes}-${dia}T00:00:00-03:00`
        ).toISOString();

        const dados = {
            "datConsulta":dataISO,
            "codProfissional":profissionalId,
            "codSiasusSms":tipoAgenda,
            "tipVisualizacao":1,
            "codAcaoOrigem":"32",
            "codGrupoEspecialidade":idCBOProfissional,
            "indTeleatendimento":false,
            "session":FAST_SessionId
        }

        const response = await window.electron.getOpcoesBloqueio(dados)
        console.log(response)

        setOpcoesBloqueio(response)
    }

    //BLOQUEAR ADM UM HORARIO
    const bloqueioADMUnico = async (codParametroAgenda, seqAgenda, codTipoAgendamento, horaAgendado) => {
        
        const dados =
        [
            {
                "CodParametroAgenda":codParametroAgenda,
                "SeqAgenda":seqAgenda,
                "NumAnoCompetencia":new Date().getFullYear(),  // bruh; o request pede o ano por algum motivo
                "CodTipoAgendamento": codTipoAgendamento
            }
        ]

        await window.electron.bloqueioADMUnico(dados)


        //log
        const nomeProfissionalDonoDaAgenda = profissionais.find(agenda => agenda.value.split(",")[0] == profissionalId).texto.split(" - ")[0].trim()
        const bloqueioSelecionado = opcoesBloqueio.find((bloqueio) => (
            String(bloqueio.value) === String(codTipoAgendamento)
        ))
        addRegister(dadosFormatados.unidade, dadosFormatados?.nome, nomeProfissionalDonoDaAgenda, "Bloqueio", bloqueioSelecionado?.text || String(codTipoAgendamento), horaAgendado)

        await verificarHorariosDoDia()
    }




    
    const verificarHorariosDoDia = async () => {

        if (profissionalId == "") {
            alert("Selecione um profissional")
            return
        }

        console.log("Verificando horarios do dia " + data_selecionada)
        const dados = {
            "datConsulta": data_selecionada,
            "codProfissional": profissionalId,
            "codSiasusSms": tipoAgenda,
            "tipVisualizacao": 1,
            "codAcaoOrigem": "0",
            "codGrupoEspecialidade": idCBOProfissional,
            "indTeleatendimento": false,
            "indMobilidade": false,
            "session": FAST_SessionId
        }
        
        const resposta = await window.electron.verificarHorariosDoDia(dados)

        if (opcoesBloqueio.length === 0) {
            await getOpcoesBloqueio() // atualiza os bloqueios disponiveis
        }

        setHorarios(resposta)
    }



    
    useEffect(() => {
        async function carregar() {
            await getDadosLogin()
            const dados = await window.electron.consultarProfissionaisComAgendas();
            
            setProfissionais(dados);
            const dadosFormatados = await window.electron.getDadosFormatados()
            setDadosFormatados(dadosFormatados)
        }
        
        carregar();
    }, []);
    
    function selecionarProfissional(e) {
        const value = e.target.value;
        setProfissionalSelecionado(value);
        
        // Pega apenas o primeiro número
        const id = value.split(",")[0];
        const tipoAgenda = value.split(",")[1];
        const CBOProfissional = value.split(",")[2];
        
        setProfissionalId(id);
        setTipoAgenda(tipoAgenda);
        setIdCBOProfissional(CBOProfissional);
        
    }

    bloqueioRef.current = bloqueioADMUnico
    deletarRef.current = deletarAgendamentoUsuario
    agendarRef.current = agendarUsuarioPorCPFouCNS
    atualizarRef.current = verificarHorariosDoDia
    
    
    
    //cns 705408433308590 coduser 106780 name DONIZETI DE ALMEIDA
    
    
    
    
    return (
        <div className='container flex-center' style={{flexDirection: "column", justifyContent: "flex-start", paddingTop: 80}}>

            <HomeButton />

            {profissionaisDuplicados.length > 0 && (
                <div className="selecaoProfissionalOverlay">
                    <section
                        className="selecaoProfissionalModal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="titulo-selecao-profissional"
                    >
                        <h2 id="titulo-selecao-profissional">Escolha o profissional</h2>
                        <p>Há mais de uma agenda para este nome. Selecione a opção correta:</p>
                        <div className="selecaoProfissionalOpcoes">
                            {profissionaisDuplicados.map((profissional, index) => {
                                const [id, tipo, cbo] = profissional.value.split(",")
                                return (
                                    <button
                                        key={`${profissional.value}-${index}`}
                                        type="button"
                                        className="selecaoProfissionalOpcao"
                                        onClick={() => resolverEscolhaProfissional(profissional)}
                                    >
                                        <span>{profissional.texto}</span>
                                        <small>ID: {id} | Agenda: {tipo} | CBO: {cbo}</small>
                                    </button>
                                )
                            })}
                        </div>
                        <button
                            type="button"
                            className="selecaoProfissionalCancelar"
                            onClick={() => resolverEscolhaProfissional(null)}
                        >
                            Cancelar importação
                        </button>
                    </section>
                </div>
            )}

        

        <div className='configs flex-center' style={{}}> 
            
            
            
            
            <h1>Consultar Agendas</h1>

            {/* BOTOES */}
            {/* <button onClick={consultarProfissionaisComAgendas}>pagina consultar agendas</button> */}
                
            {/* metadados */}
            <div className='metadados'>
                Metadados:
                <p>ID Do Profissional: {profissionalId}</p>
                <p>Tipo Agenda: {tipoAgenda}</p>
                <p>CBO Profissional: {idCBOProfissional}</p>
                <button style={{transform: "scale(0.9)", display: "flex", justifyContent: "space-around", alignItems: "center" }} onClick={salvar}> <SaveAll /> Agendar Todos</button>
            </div>
            
            <div className='selectDias flex-center'>
                <button onClick={verificarHorariosDoDia}>Consultar Hórarios</button>
                {/* <button onClick={async() => console.log(await getNomePorDocumento("1"))}>Verificar Nome</button> */}

                
                <input className='inputData' type="date" value={data_selecionada.split("/").reverse().join("-")} onChange={(e) => {
                    const data = e.target.value; // yyyy-mm-dd
                    const [ano, mes, dia] = data.split("-");
                    setData_selecionada(`${dia}/${mes}/${ano}`);
                }}
                ></input>

                {/* <button onClick={async() => await cadastroControler.CadastrarUsuarioCNS(706402125892480)}>Test cadastro</button> */}

               


            </div>

            

            <div style={{ display: "flex", alignItems: "center", flexWrap: "wrap" }}>
                <button type="button" onClick={() => inputPdfRef.current?.click()}>
                    Importar PDF
                </button>
                <button
                    type="button"
                    disabled={lote.ativo}
                    onClick={() => {
                        if (profissionais.length === 0) {
                            alert("Aguarde a lista de profissionais carregar.")
                            return
                        }
                        const confirmar = window.confirm(
                            "Importar vários PDFs de uma vez\n\n" +
                            "Selecione todos os PDFs (um por dia/profissional). " +
                            "Cada PDF será agendado automaticamente na data e na agenda do profissional que constam nele.\n\n" +
                            "Vagas já ocupadas são ignoradas, então reimportar o mesmo PDF não duplica agendamentos."
                        )
                        if (confirmar) inputLoteRef.current?.click()
                    }}
                >
                    {lote.ativo ? "Importando..." : "Importar vários PDFs"}
                </button>
                {nomeArquivoPdf && (
                    <span
                        title={nomeArquivoPdf}
                        style={{
                            maxWidth: "60vw",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                        }}
                    >
                        {nomeArquivoPdf}
                    </span>
                )}
            </div>
            <input
                ref={inputPdfRef}
                type="file"
                accept=".pdf,application/pdf"
                onChange={importarPdf}
                style={{ display: "none" }}
            />
            <input
                ref={inputLoteRef}
                type="file"
                accept=".pdf,application/pdf"
                multiple
                onChange={importarVariosPdfs}
                style={{ display: "none" }}
            />

            {(lote.ativo || lote.resultados.length > 0) && (
                <div className="loteImportacao">
                    <div className="loteImportacaoTopo">
                        <strong>
                            {lote.ativo
                                ? `Importando ${lote.atual}`
                                : `Importação concluída: ${lote.resultados.length} PDF(s)`}
                        </strong>
                        {!lote.ativo && (
                            <button
                                type="button"
                                onClick={() => setLote({ ativo: false, atual: "", total: 0, resultados: [] })}
                            >
                                Limpar
                            </button>
                        )}
                    </div>
                    {lote.resultados.map((resultado, index) => (
                        <div key={`${resultado.arquivo}-${index}`} className={`loteItem loteItem-${resultado.status}`}>
                            <p className="loteItemTitulo">
                                {resultado.data && <span>{resultado.data} · </span>}
                                {resultado.profissional || resultado.arquivo}
                            </p>
                            <p className="loteItemInfo">
                                {resultado.status === "erro" || resultado.status === "cancelado"
                                    ? resultado.mensagem
                                    : `${resultado.agendados} agendado(s) · ${resultado.pulados} já ocupado(s) · ${resultado.falhas.length} com erro`}
                            </p>
                            {resultado.falhas.map((falha, i) => (
                                <p className="loteItemFalha" key={`${falha.hora}-${i}`}>
                                    {falha.hora} · CNS {falha.cns} — {falha.motivo}
                                </p>
                            ))}
                        </div>
                    ))}
                </div>
            )}


            {/* SELECT DO PROFISSIONAL */}
            <select value={profissionalSelecionado} onChange={selecionarProfissional} className='selectProfissional'>
            <option style={{textAlign: "center"}} value="">SELECIONE O PROFISSIONAL</option>
            {profissionais.map((profissional) => (
                <option
                key={profissional.value}
                value={profissional.value}
                >
                {profissional.texto}    
                </option>
            ))}
            </select>

            
            {/* <button onClick={() => console.log(horarios)}>printar horarios no console</button> */}
            {/* <button onClick={() => getUserIDByCNS(704503385992918)}>Testar get userID pelo cns</button> */}
        </div>



        {/* ^^ menu superior ^^   |   vv menu inferior vv */}

            <div className="container-inferior-horarios">
            
                <div className="horariosContainer" style={{}}>
                    <div className="titulo-horarios" style={{justifyContent: "space-between"}}>
                        <p >Horarios: </p> 
                        <div style={{flexDirection: "row", alignItems: "center"}}>
                            <span style={{marginRight: 10}}>Modo compacto</span>
                            <SwitchMUI checked={compacto} onChange={(e) => setCompacto(e.target.checked)} />
                        </div>
                    </div>
                {horarios &&
                    horarios.map((horario) => (
                        <HorarioAgenda
                            key={horario.seqAgenda}
                            horario={horario}
                            cns={cnsParaAgendar[horario.seqAgenda] || ""}
                            isInputAtivo={inputAtivo === horario.seqAgenda}
                            opcoesBloqueio={opcoesBloqueio}
                            setInputAtivo={setInputAtivo}
                            setCnsParaAgendar={setCnsParaAgendar}
                            bloqueioRef={bloqueioRef}
                            deletarRef={deletarRef}
                            agendarRef={agendarRef}
                            atualizarRef={atualizarRef}
                            compacto={compacto}
                        />
                    )) || "Selecione o profissional e a data"}
                </div>

                <div className="erros-agendamento-container">


                    <div className="titulo-horarios">
                        <p>Erros:</p>
                    </div>

                    <div className="respostaCadastro">
                        {respostaCadastro}
                    </div>
                    {Object.entries(errosAgendamento).map(([seqAgenda, documento]) => {
                        const horario = horarios?.find(
                            h => String(h.seqAgenda) === String(seqAgenda)
                        )
                        
                        return (
                            <div className="erroAgendamentoBlock" key={seqAgenda}>
                                <div className="erroAgendamentoInfo">
                                    <p className="erroAgendamentoHora">{horario?.hora || "Horário não encontrado"}</p>
                                    <p><strong>CNS:</strong> {documento}</p>
                                </div>
                                <button
                                    type="button"
                                    className="erroAgendamentoBotao"
                                    onClick={() => setRespostaCadastro(cadastroControler.CadastrarUsuarioCNS(documento))}
                                >
                                    Tentar Cadastrar
                                </button>
                            </div>
                        )
                    })}
                </div>

            </div>
            
        </div>
        )
    }