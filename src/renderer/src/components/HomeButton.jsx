import "../assets/main.css"
import casinha from '../assets/home.png'
import logo from '../assets/celerelogo.png'
import { useLocation, useNavigate } from "react-router-dom"

// Título exibido na barra superior de acordo com a rota
const titulos = {
    "/home": "Início",
    "/consultaragendas": "Agendar consultas",
    "/agendarcoletas": "Agendar coletas",
    "/filas": "Filas de atendimento",
    "/analytics": "Relatórios",
<<<<<<< HEAD
=======
    "/agenda": "Agenda",
>>>>>>> a69bbae (Quarto commit)
    "/testandopesquisa": "Pesquisa",
}

export default function HomeButton() {

    const navigate = useNavigate()
    const { pathname } = useLocation()
    const rota = pathname.toLowerCase()

    // O Painel (TV de chamadas) ocupa a tela toda, então só ganha um botão discreto
    if (rota === "/painel") {
        return (
            <div className='go-to-home-btn floating' title="Voltar ao início" onClick={() => navigate('/Home')}>
                <img className='casinha' src={casinha} alt="Início" />
            </div>
        )
    }

    return (
        <header className="topbar">
            <div className="topbarBrand">
                <img src={logo} alt="" />
                <span>CÉLERE</span>
            </div>

            {titulos[rota] && (
                <>
                    <div className="topbarDivider" />
                    <span className="topbarTitle">{titulos[rota]}</span>
                </>
            )}

            <div className="topbarSpacer" />

            {rota !== "/home" && (
                <div className='go-to-home-btn' onClick={() => navigate('/Home')}>
                    <img className='casinha' src={casinha} alt="" />
                    <span>Início</span>
                </div>
            )}
        </header>
    )
}
