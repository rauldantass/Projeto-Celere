import HomeButton from "../components/HomeButton";
import * as filaControler from "../../services/FilaControler.js"
import * as acoesDaFilaControler from "../../services/AcoesDaFilaControler.js"
import { useEffect, useRef, useState } from "react";
import { Printer, Trash2, RefreshCw } from "lucide-react"
import Spinner from "../components/Spinner.jsx"
import LadraoDeFila from "../components/LadraoDeFila.jsx"
import "../assets/main.css"


export default function Filas(){

    const [filas, setFilas] = useState([])
    const [filaSelecionada, setFilaSelecionada] = useState(null)
    const [pacientes, setPacientes] = useState([])
    const [carregandoPacientes, setCarregandoPacientes] = useState(false)
    const [removendo, setRemovendo] = useState(null)      // CodUsuario do paciente sendo removido
    const [removendoTodos, setRemovendoTodos] = useState(false)
    const [progresso, setProgresso] = useState({ feitos: 0, total: 0 })
    const [aviso, setAviso] = useState(null)               // { tipo: "ok" | "erro", texto }
    const [ladrao, setLadrao] = useState(null)             // { lista, saindo } enquanto a animação do roubo roda
    const conteudoRef = useRef(null)
    const roubadoRef = useRef(null)                        // resolve quando o último card entra no saco
    const saiuRef = useRef(null)                           // resolve quando o personagem sai de cena

    const ocupado = removendo !== null || removendoTodos

    const carregarFilas = async () => {
        const filas = await filaControler.getFilasPage();
        setFilas(filas);
        return filas
    }

    // Recarrega a lista de pacientes da fila (e os contadores das filas)
    const carregarPacientes = async (fila) => {
        setCarregandoPacientes(true)
        try {
            const response = await filaControler.getPacientesFila(fila)
            setPacientes(response)
        } finally {
            setCarregandoPacientes(false)
        }
    }

    //roda toda vez que a pagina carrega
    useEffect(() => {
        carregarFilas()
    }, []);


    //roda ao clicar em uma fila
    const handleFilaSelection = async (fila) => {
        if (ocupado) return
        setAviso(null)
        setFilaSelecionada(fila)
        await carregarPacientes(fila)
    }

    const handleAtualizar = async () => {
        if (!filaSelecionada || ocupado) return
        setAviso(null)
        await carregarPacientes(filaSelecionada)
        await carregarFilas()
    }

    const handleGerarPdfUltimoProntuario = async (CodUsuario) => {
        const response = await acoesDaFilaControler.preparaRelatorio(CodUsuario)
        await window.electron.imprimirPDFBase64(response)
    }

    // Tira UM paciente da fila
    const handleTirarPacientedaFila = async (paciente) => {
        if (ocupado) return

        const nome = paciente.NomUsuario?.split("-")[0]?.trim() || "este paciente"
        if (!window.confirm(`Tirar ${nome} da fila "${filaSelecionada?.DscAcao}"?`)) return

        setAviso(null)
        setRemovendo(paciente.CodUsuario)

        const resultado = await filaControler.tirarDaFila(paciente)

        if (resultado.sucesso) {
            // remove da tela na hora e depois confirma com o servidor
            setPacientes(atual => atual.filter(p => p !== paciente))
            setAviso({ tipo: "ok", texto: `${nome} foi retirado(a) da fila.` })
        } else {
            setAviso({ tipo: "erro", texto: `Não foi possível tirar ${nome} da fila. ${resultado.mensagem || ""}` })
        }

        setRemovendo(null)
        await carregarPacientes(filaSelecionada)
        await carregarFilas()
    }

    // Tira TODOS os pacientes da fila selecionada
    const handleTirarTodosDaFila = async () => {
        if (ocupado || !filaSelecionada || pacientes.length === 0) return

        const confirmar = window.confirm(
            `Tirar TODOS os ${pacientes.length} pacientes da fila "${filaSelecionada.DscAcao}"?\n\nEssa ação não pode ser desfeita.`
        )
        if (!confirmar) return

        setAviso(null)
        setRemovendoTodos(true)
        setProgresso({ feitos: 0, total: pacientes.length })

        // Tira uma "foto" da lista visível para o personagem agarrar (a cópia voa por cima de tudo)
        const itens = Array.from(conteudoRef.current?.querySelectorAll("[data-paciente-card]") ?? [])
            .map(el => ({ el, r: el.getBoundingClientRect() }))
            .filter(({ r }) => r.bottom > 0 && r.top < window.innerHeight && r.height > 0)
            .slice(0, 40)
            .map(({ el, r }, i) => ({
                chave: `${el.dataset.pacienteCard}-${i}`,
                rect: { left: r.left, top: r.top, width: r.width, height: r.height },
                html: el.outerHTML
            }))

        let lista = null
        if (itens.length > 0) {
            const margem = 8
            const left = Math.min(...itens.map(i => i.rect.left)) - margem
            const top = Math.min(...itens.map(i => i.rect.top)) - margem
            const right = Math.max(...itens.map(i => i.rect.left + i.rect.width)) + margem
            const bottom = Math.max(...itens.map(i => i.rect.top + i.rect.height)) + margem
            lista = { rect: { left, top, width: right - left, height: bottom - top }, itens }
        }

        const roubado = new Promise(resolve => { roubadoRef.current = resolve })
        const saiu = new Promise(resolve => { saiuRef.current = resolve })
        setLadrao({ lista, saindo: false })

        // As requisições ao PEC rodam em paralelo, ao mesmo tempo que a animação
        const [resultado] = await Promise.all([
            filaControler.tirarTodosDaFila(
                pacientes,
                (feitos, total) => setProgresso({ feitos, total })
            ),
            roubado
        ])

        // Só ficam na tela os que falharam; o personagem foge com o resto
        const falhou = new Set(resultado.falhas.map(f => f.paciente))
        setPacientes(atual => atual.filter(p => falhou.has(p)))
        setLadrao(atual => atual && { ...atual, saindo: true })
        await saiu
        setLadrao(null)

        if (resultado.falhas.length === 0) {
            setAviso({ tipo: "ok", texto: `${resultado.ok} paciente(s) retirado(s) da fila.` })
        } else {
            setAviso({
                tipo: "erro",
                texto: `${resultado.ok} de ${resultado.total} retirado(s). ${resultado.falhas.length} falharam — confira a lista e tente novamente.`
            })
        }

        setRemovendoTodos(false)
        await carregarPacientes(filaSelecionada)
        await carregarFilas()
    }


    return(
        <div className="container flex-center filasPage">
            <HomeButton/>

            {/* FILAS */}
            <div className="configs filas filasLista">
                {filas.length > 0 ? filas.map(
                    (fila, __index) => {
                        const selecionada = filaSelecionada?.CodAcaoDestino === fila.CodAcaoDestino && filaSelecionada?.DscAcao === fila.DscAcao
                        return(
                            <div key={__index} className={selecionada ? "filaItem filaSelected" : "filaItem"} onClick={() => handleFilaSelection(fila)}>
                                <p>{fila.DscAcao}</p>
                                <p>{fila.QtdUsuario}</p>
                            </div>
                        )
                    }
                ) : <span className="filasVazio">Carregando...</span>}
            </div>


            {/* CONTEUDO FILAS */}
            <div className="configs filas filasConteudo" ref={conteudoRef}>

                {filaSelecionada && (
                    <div className="filasToolbar">
                        <div className="filasToolbarTitulo">
                            <strong>{filaSelecionada.DscAcao}</strong>
                            <span>{pacientes.length} paciente(s)</span>
                        </div>

                        <div className="filasToolbarAcoes">
                            <button className="buttonSecondary" onClick={handleAtualizar} disabled={ocupado || carregandoPacientes}>
                                <RefreshCw size={16} /> Atualizar
                            </button>
                            <button className="buttonDanger" onClick={handleTirarTodosDaFila} disabled={ocupado || carregandoPacientes || pacientes.length === 0}>
                                {removendoTodos
                                    ? <><Spinner width={16} height={16} borderWidth={2} /> {progresso.feitos}/{progresso.total}</>
                                    : <><Trash2 size={16} /> Tirar todos da fila</>}
                            </button>
                        </div>
                    </div>
                )}

                {aviso && (
                    <div className={aviso.tipo === "ok" ? "filasAviso ok" : "filasAviso erro"} onClick={() => setAviso(null)}>
                        {aviso.texto}
                    </div>
                )}

                {!filaSelecionada ? (
                    <span className="filasVazio">Selecione uma fila ao lado</span>
                ) : carregandoPacientes && pacientes.length === 0 ? (
                    <span className="filasVazio">Carregando...</span>
                ) : pacientes.length === 0 ? (
                    <span className="filasVazio">Nenhum paciente nesta fila</span>
                ) : pacientes.map(
                    (paciente, idx) => {
                        const prio = paciente.CorPriorizacaoFila?.split(":")[1]?.replace(";", "50")
                        const elementosNome = paciente.NomUsuario.split("-")
                        const estaRemovendo = removendo === paciente.CodUsuario
                        return(
                            <div className={ladrao ? "itemHover itemRoubado" : "itemHover"} key={paciente.CodUsuario ?? idx}>
                                <div className="pacienteFila" data-paciente-card={paciente.CodUsuario ?? idx} style={{backgroundColor: prio ?? "#7070704b"}}>
                                    <div className="pacienteFilaInfo">
                                        <span className="pacienteFilaNome">{elementosNome[0]}</span>
                                        {elementosNome.slice(1).map((el, i) => (
                                            <span key={i} className="pacienteFilaDado">{el}</span>
                                        ))}
                                    </div>

                                    <div className="pacienteFilaAcoes">
                                        <button className="buttonDanger" disabled={ocupado} onClick={() => handleTirarPacientedaFila(paciente)}>
                                            {estaRemovendo ? <Spinner width={16} height={16} borderWidth={2} /> : <Trash2 size={16} />} Tirar da fila
                                        </button>
                                        <button disabled={ocupado} onClick={() => handleGerarPdfUltimoProntuario(paciente.CodUsuario)}>
                                            <Printer size={16} /> Imprimir ficha
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )
                    }
                )}
            </div>


            {ladrao && (
                <LadraoDeFila
                    lista={ladrao.lista}
                    saindo={ladrao.saindo}
                    onRoubado={() => roubadoRef.current?.()}
                    onSaiu={() => saiuRef.current?.()}
                />
            )}
        </div>
    )
}
