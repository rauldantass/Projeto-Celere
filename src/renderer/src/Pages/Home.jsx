import { useEffect, useRef, useState } from 'react'
import * as scripts from '../../../main/scripts/scripts.js'
import { useNavigate } from 'react-router-dom'
import HomeButton from '../components/HomeButton.jsx'
import Spinner from '../components/Spinner.jsx'
import splash from '../assets/celeresplash2.gif'
import splash2 from '../assets/teste.gif'
import { testForKillSwitch } from '../../services/dbcursor.js'
import HasUpdate from "./HasUpdate.jsx"
import "../assets/main.css"
import EasterEggs, { DrSusEgg, FRASES_DR_SUS } from '../components/EasterEggs.jsx'
<<<<<<< HEAD
import { UserRound, LogIn, CalendarCheck, FlaskConical, ListOrdered, MonitorPlay, ChartColumn, Lock } from 'lucide-react'
=======
import { UserRound, LogIn, CalendarCheck, FlaskConical, ListOrdered, MonitorPlay, ChartColumn, Lock, CalendarRange } from 'lucide-react'
>>>>>>> a69bbae (Quarto commit)


//informações da versao
const patchNotesGreen = [
<<<<<<< HEAD
=======
	"Novo: em Agendar coletas, botão \"Importar vários PDFs\" para agendar coletas de exames de vários dias de uma só vez",
>>>>>>> a69bbae (Quarto commit)
	"Novo: em Consultar Agendas, botão \"Importar vários PDFs\" para marcar consultas de vários dias de uma só vez",
	"Melhorias visuais na pagina Agendar Consultas",
	"Agora ao serem resolvidos, os erros saem da lista de erros dinamicamente",
]

const patchNotesRed = []

let cachedHomeLogin




function Home() {

	const ipcHandle = () => window.electron.ipcRenderer.send('ping')
	const navigate = useNavigate()
	
	const [teste, setTeste] = useState()
	const [dados, setDados] = useState(() => cachedHomeLogin?.dados)
	const [nome, setNome] = useState(() => cachedHomeLogin?.nome)
	const [ocupacao, setOcupacao] = useState(() => cachedHomeLogin?.ocupacao)
	const [unidade, setUnidade] = useState(() => cachedHomeLogin?.unidade)
	const [subModulo, setSubModulo] = useState()
	const [version, setVersion] = useState()
	const [hasUpdate, setHasUpdate] = useState(false)

	// Easter egg: 3 cliques seguidos no gif da logo alternam o Dr. SUS no banner
	const [fraseDrSus, setFraseDrSus] = useState(null)
	const cliquesLogo = useRef({ count: 0, timer: null })
	const handleLogoClick = () => {
		const c = cliquesLogo.current
		c.count += 1
		clearTimeout(c.timer)
		if (c.count >= 3) {
			c.count = 0
			setFraseDrSus((atual) => atual ? null : FRASES_DR_SUS[Math.floor(Math.random() * FRASES_DR_SUS.length)])
			return
		}
		c.timer = setTimeout(() => { c.count = 0 }, 3000)
	}


	const [FAST_SessionId, setFAST_SessionId] = useState(() => cachedHomeLogin?.FAST_SessionId || "")
	const getDadosLogin = async () => {
		const response = await window.electron.dadosLogin()
		const FAST_SessionId = await window.electron.getFastMedicSession()
		setDados(response)
		console.log("dados login", response)
		setFAST_SessionId(FAST_SessionId)

		if (response){
			const [nome, ocupacao] = response[0]
			.replace("Bem vindo ", "")
			.split(":")

			const unidade = response[1].replace("Estabelecimento: ", "")

			cachedHomeLogin = {
				dados: response,
				nome: nome.trim(),
				ocupacao: ocupacao.trim(),
				unidade: unidade.trim(),
				FAST_SessionId
			}
			setNome(nome.trim())
			setOcupacao(ocupacao.trim())
			setUnidade(unidade.trim())
		} else {
			alert("erro ao pegar os dados do login")
		}
	}
	
	function getFastMedicSession() {
		window.electron.getFastMedicSession()
	}
	
	
	async function buscarProfissional() {
		const dados = {
			nomeProfissional: "andreia ast",
			conselho: "",
			numCNS: "",
			numCPF: "",
			idQuery: 8,
			sglOrgao: null,
			codGrupoEspecialidade: null,
			session: FAST_SessionId
		}
		
		const response = await window.electron.buscarProfissional(dados)
		setTeste(response)
		console.log(response)
	}
	
	const openLoginPage = async () => {

		const killswitch = await testForKillSwitch()

		if (killswitch.KillSwitch == true){
			alert(killswitch.message || "Kill Switch foi ativada, contate o suporte.")
			window.electron.closeElectron()
			return
		}


		if (dados) {
			limparCache()
		}

		window.electron.openLoginPage()
	}
	
	const consoleLogCookies = () => {
		window.electron.consoleLogCookies()
	}

	const limparCache = async () => {
		const confirm = await window.electron.limparCache()
		if (confirm) {
			cachedHomeLogin = null
        setDados(null)
        setNome("")
        setOcupacao("")
        setUnidade("")
        setFAST_SessionId("")

    	}
	}

	
	
	useEffect(() => {
		window.electron.sendDadosUnidade(async(dados) => {
			await getDadosLogin()
			const [nome, ocupacao] = dados[0]
			.replace("Bem vindo ", "")
			.split(":")

			const unidade = dados[1].replace("Estabelecimento: ", "")

			setNome(nome.trim())
			setOcupacao(ocupacao.trim())
			setUnidade(unidade.trim())

		})
		async function getVersion() {
			let version = await window.electron.getVersion()
			let hasUpdate = await window.electron.hasUpdate()
			setVersion(version)
			setHasUpdate(hasUpdate)
		}
		getVersion()
	}, [])
	
	
	
	//return caso tenho attt

	if (hasUpdate){
		return(
			<HasUpdate/>
		)
	}
	
	
	return (
		<div className="container homePage">

			<HomeButton/>

			<main className="homeLayout">

				{/* COLUNA ESQUERDA: sessão */}
				<div className="homeColumn">
					<section className="card">
						<div className="cardHeader"><UserRound size={16} /> Sessão</div>
						<div className="cardBody">
							{dados ?
								<>
									<span className="sessionStatus">Conectado</span>
									<div className="sessionRow"><small>Usuário</small><span>{nome || ""}</span></div>
									<div className="sessionRow"><small>Ocupação</small><span>{ocupacao || ""}</span></div>
									<div className="sessionRow"><small>Unidade</small><span>{unidade || ""}</span></div>
									<div className="sessionRow"><small>Módulo</small><span>{dados?.[2]?.replace("SubMódulo: ", "")}</span></div>
								</>
							:
								<div className="sessionWaiting">
									<Spinner/>
									<span>Aguardando Login...</span>
								</div>
							}
							<button className="homeLoginBtn" onClick={openLoginPage}>
								<LogIn size={16} /> {dados ? "Atualizar Login" : "Login"}
							</button>
						</div>
					</section>
				</div>

				{/* COLUNA CENTRAL: banner + módulos */}
				<div className="homeColumn">
					<section className="heroCard">
						<img src={splash2} alt="Célere" onClick={handleLogoClick} style={{ cursor: "pointer" }} />
						{fraseDrSus ?
							<DrSusEgg frase={fraseDrSus} />
						:
							<div className="heroText">
								<h2>{nome ? `Olá, ${nome.split(" ")[0]}` : "Bem-vindo"}</h2>
								<p>{unidade || "Faça login para começar"}</p>
							</div>
						}
					</section>

					<h3 className="sectionTitle">Módulos</h3>

					<div className="moduleGrid">
						{dados ?
							<>
								<button className="moduleTile" onClick={() => navigate('/ConsultarAgendas')}>
									<span className="moduleIcon"><CalendarCheck size={22} /></span>
									<strong>Agendar consultas</strong>
									<span className="moduleDesc">Consulte as agendas dos profissionais e agende pacientes.</span>
								</button>
								<button className="moduleTile verde" onClick={() => navigate('/AgendarColetas')}>
									<span className="moduleIcon"><FlaskConical size={22} /></span>
									<strong>Agendar coletas</strong>
									<span className="moduleDesc">Agende coletas de exames, inclusive em lote por PDF.</span>
								</button>
								<button className="moduleTile teal" onClick={() => navigate('/Filas')}>
									<span className="moduleIcon"><ListOrdered size={22} /></span>
									<strong>Filas de atendimento</strong>
									<span className="moduleDesc">Acompanhe as filas e imprima fichas dos pacientes.</span>
								</button>
								<button className="moduleTile roxo" onClick={() => navigate('/Painel')}>
									<span className="moduleIcon"><MonitorPlay size={22} /></span>
									<strong>Painel</strong>
									<span className="moduleDesc">Painel de chamadas para exibir na TV da recepção.</span>
								</button>
<<<<<<< HEAD
								<button className="moduleTile vermelho" onClick={() => navigate('/ConsultarPacientes')}>
									<span className="moduleIcon"><FlaskConical size={22} /></span>
									<strong>Agenda</strong>
									<span className="moduleDesc">Montagem e Bloquieo de Agenda.</span>
=======
								<button className="moduleTile vermelho" onClick={() => navigate('/Agenda')}>
									<span className="moduleIcon"><CalendarRange size={22} /></span>
									<strong>Agenda</strong>
									<span className="moduleDesc">Estenda os bloqueios de horários de um profissional para o restante da agenda.</span>
>>>>>>> a69bbae (Quarto commit)
								</button>
							</>
						: 
							<div className="moduleEmpty">
								<Lock size={20} />
								<span>Faça login para liberar os módulos.</span>
							</div>
						}

						{nome?.toLowerCase().includes("celere") &&
							<button className="moduleTile" onClick={() => navigate('/Analytics')}>
								<span className="moduleIcon"><ChartColumn size={22} /></span>
								<strong>Relatórios</strong>
								<span className="moduleDesc">Central de registros de atividade por unidade.</span>
							</button>
						}
					</div>

					{/* //EASTER EGGS */}
					<EasterEggs nome={nome}/>
				</div>

				{/* COLUNA DIREITA: notas da versão */}
				<div className="homeColumn">
					<div className='patchNotes'>

						<p className='patchNotesTitle'>Versão {version}_public</p>

						<section className='patchNotesSection patchNotesRed'>
							<h2>Remoções e alterações</h2>
							<ul>
								{patchNotesRed.length === 0 && (
									<li className='patchNotesEmpty'>Sem remoções nesta versão.</li>
								)}
								{patchNotesRed.map((item, index) => (
									<li key={`remocao-${index}`}>{item}</li>
								))}
							</ul>
						</section>

						<section className='patchNotesSection patchNotesGreen'>
							<h2>Adições e correções</h2>
							<ul>
								{patchNotesGreen.map((item, index) => (
									<li key={`adicao-${index}`}>{item}</li>
								))}
							</ul>
						</section>

					</div>
				</div>

			</main>

		</div>
	)
}

export default Home



/// só anotando, o metode de buscar ids de profissional, sera pelo link,
///  consulta agenda, ao carregar a pagina ele da todos os profissionais com agendas criadas
/// e seus respectivos ids
/// ja usuarios, tera q ser pela pesquisa da recepcao

// get agendas https://sistema.saudepublica.digital/celere.embudasartes/Pep/Agenda/ConsultaAgendamentoInicialToMaster