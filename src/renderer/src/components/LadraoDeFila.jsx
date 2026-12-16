import { useEffect, useLayoutEffect, useRef, useState } from "react"
import { motion } from "motion/react"
import ladraoImg from "../assets/ladrao.webp"
import ladraoSorrisoImg from "../assets/ladrao_sorriso.webp"

// Pontos da imagem (0 a 1, relativos à largura/altura dela)
const BOCA_DO_SACO = { x: 0.56, y: 0.76 }   // onde a lista "cai" dentro do saco
const PINCA = { x: 0.025, y: 0.31 }         // ponta dos dedos da mão esticada (onde ele agarra)

const ENTRADA_S = 0.65     // personagem entrando na tela
const ROUBO_S = 2.8        // tempo total: esticar a mão -> agarrar -> puxar -> jogar no saco
const SORRISO_S = 1.1      // tempo que ele fica rindo antes de liberar a saída

// Linha do tempo do roubo (frações de ROUBO_S)
const T_ALCANCA = 0.20     // mão chegou na lista
const T_AGARRA = 0.32      // lista agarrada (pinça fechada)
const T_PUXA = 0.58        // mão voltou ao lugar, arrastando a lista
const T_ARCO = 0.80        // lista a caminho do saco
// 1.0 = lista dentro do saco

const limitar = (n, min, max) => Math.min(max, Math.max(min, n))

/**
 * Overlay em tela cheia: o personagem entra pela direita, ESTICA A MÃO até a lista de
 * pacientes, agarra, puxa e joga no saco. Depois troca para o rosto de sorriso maligno.
 *
 * Props:
 *  - lista: { rect: {left, top, width, height}, itens: [{ chave, rect, html }] } | null
 *  - saindo: quando vira true, o personagem sai de cena
 *  - onRoubado: chamado quando a lista entrou no saco e ele já riu um pouco
 *  - onSaiu: chamado quando o personagem terminou de sair
 */
export default function LadraoDeFila({ lista = null, saindo = false, onRoubado, onSaiu }) {
    const wrapperRef = useRef(null)
    const [geo, setGeo] = useState(null)         // medidas do personagem em coordenadas da janela
    const [entrou, setEntrou] = useState(false)
    const [roubou, setRoubou] = useState(false)  // lista já entrou no saco -> rosto de sorriso
    const jaAvisou = useRef(false)

    // mede onde ficam a pinça e o saco (o wrapper não sofre transform, então a medida é estável)
    useLayoutEffect(() => {
        const medir = () => {
            const r = wrapperRef.current?.getBoundingClientRect()
            if (!r) return
            setGeo({
                largura: r.width,
                pinca: { x: r.left + r.width * PINCA.x, y: r.top + r.height * PINCA.y },
                saco: { x: r.left + r.width * BOCA_DO_SACO.x, y: r.top + r.height * BOCA_DO_SACO.y }
            })
        }
        medir()
        window.addEventListener("resize", medir)
        return () => window.removeEventListener("resize", medir)
    }, [])

    // sem lista visível para roubar: vai direto para o sorriso quando ele entrar
    useEffect(() => {
        if (entrou && !lista) setRoubou(true)
    }, [entrou, lista])

    // depois de rir um pouco, libera a saída
    useEffect(() => {
        if (!roubou || jaAvisou.current) return
        const timer = setTimeout(() => {
            jaAvisou.current = true
            onRoubado?.()
        }, SORRISO_S * 1000)
        return () => clearTimeout(timer)
    }, [roubou, onRoubado])

    // ---- trajetórias (personagem esticando o braço + lista agarrada) ----
    let alcance = 0
    let trajLista = null
    if (entrou && geo && lista) {
        const { rect } = lista
        // quanto o personagem precisa avançar para a pinça chegar na lista
        alcance = limitar(geo.pinca.x - (rect.right ?? rect.left + rect.width) + 30, 0, geo.largura * 0.55)

        const c0 = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }
        const s1 = limitar(Math.min(150 / rect.height, 220 / rect.width), 0.08, 0.35)
        const w1 = rect.width * s1
        const h1 = rect.height * s1
        // centro da lista quando pendurada na pinça (canto superior direito preso nos dedos)
        const pendurada = (dx) => ({ x: geo.pinca.x - dx - w1 / 2 + 12, y: geo.pinca.y + h1 / 2 - 6 })
        const naMaoEsticada = pendurada(alcance)
        const naMaoRecolhida = pendurada(0)
        const meio = {
            x: (naMaoRecolhida.x + geo.saco.x) / 2,
            y: Math.min(naMaoRecolhida.y, geo.saco.y) - 60
        }
        trajLista = {
            x: [0, 0, naMaoEsticada.x - c0.x, naMaoRecolhida.x - c0.x, meio.x - c0.x, geo.saco.x - c0.x],
            y: [0, 0, naMaoEsticada.y - c0.y, naMaoRecolhida.y - c0.y, meio.y - c0.y, geo.saco.y - c0.y],
            scale: [1, 1, s1, s1, s1 * 0.8, 0.03],
            rotate: [0, 0, -8, -4, 12, 30],
            opacity: [1, 1, 1, 1, 1, 0]
        }
    }

    const tempos = [0, T_ALCANCA, T_AGARRA, T_PUXA, T_ARCO, 1]

    return (
        <div className="ladraoOverlay" aria-hidden="true">
            {/* A lista inteira (por BAIXO do personagem: a mão fica na frente e o saco "engole" a lista) */}
            {lista && geo && (
                <motion.div
                    className="ladraoLista"
                    style={{
                        left: lista.rect.left,
                        top: lista.rect.top,
                        width: lista.rect.width,
                        height: lista.rect.height
                    }}
                    initial={{ x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }}
                    animate={trajLista ?? { x: 0, y: 0, scale: 1, rotate: 0, opacity: 1 }}
                    transition={{ duration: ROUBO_S, times: tempos, ease: "easeInOut" }}
                    onAnimationComplete={() => { if (trajLista) setRoubou(true) }}
                >
                    {lista.itens.map(item => (
                        <div
                            key={item.chave}
                            className="ladraoListaItem"
                            style={{
                                left: item.rect.left - lista.rect.left,
                                top: item.rect.top - lista.rect.top,
                                width: item.rect.width,
                                height: item.rect.height
                            }}
                            dangerouslySetInnerHTML={{ __html: item.html }}
                        />
                    ))}
                </motion.div>
            )}

            {/* Personagem */}
            <div ref={wrapperRef} className="ladraoPersonagem">
                {/* 1) entrada / saída de cena */}
                <motion.div
                    initial={{ x: "115%", rotate: 8 }}
                    animate={saindo ? { x: "115%", rotate: 8 } : { x: 0, rotate: 0 }}
                    transition={saindo
                        ? { duration: 0.55, ease: "easeIn" }
                        : { duration: ENTRADA_S, ease: [0.2, 0.9, 0.3, 1.15] }}
                    onAnimationComplete={() => {
                        if (saindo) onSaiu?.()
                        else setEntrou(true)
                    }}
                >
                    {/* 2) avanço para agarrar a lista e volta puxando */}
                    <motion.div
                        style={{ transformOrigin: "85% 90%" }}
                        animate={alcance > 0
                            ? {
                                x: [0, -alcance, -alcance, 0, 0, 0],
                                rotate: [0, -3, -5, 1, 0, 0]
                            }
                            : { x: 0, rotate: 0 }}
                        transition={{ duration: ROUBO_S, times: tempos, ease: "easeInOut" }}
                    >
                        {/* 3) balanço (e tremedeira de riso depois do roubo) */}
                        <motion.div
                            style={{ position: "relative" }}
                            animate={roubou
                                ? { y: [0, -9, 0], rotate: [0, 1.5, 0] }
                                : { y: [0, -7, 0], rotate: [0, -1.2, 0] }}
                            transition={{
                                duration: roubou ? 0.22 : 0.7,
                                repeat: Infinity,
                                ease: "easeInOut"
                            }}
                        >
                            <img className="ladraoImgBase" src={ladraoImg} alt="" draggable={false} />
                            <img
                                className="ladraoImgSorriso"
                                src={ladraoSorrisoImg}
                                alt=""
                                draggable={false}
                                style={{ opacity: roubou ? 1 : 0 }}
                            />
                        </motion.div>
                    </motion.div>
                </motion.div>

                {!saindo && entrou && (
                    <motion.div
                        className="ladraoBalao"
                        initial={{ opacity: 0, scale: 0.6 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ type: "spring", stiffness: 400, damping: 18 }}
                    >
                        ARROCHE OS PACIENTES AI MACHO
                    </motion.div>
                )}
            </div>
        </div>
    )
}
