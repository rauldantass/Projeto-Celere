import { useEffect, useRef, useState } from 'react'
import * as scripts from '../../../main/scripts/scripts.js'
import { useNavigate } from 'react-router-dom'
import HomeButton from '../components/HomeButton.jsx'
import Spinner from '../components/Spinner.jsx'
import splash from '../assets/celeresplash2.gif'
import splash2 from '../assets/teste.gif'
import { adicionarCidade, getCidades, removerCidade, testForKillSwitch } from '../../services/dbcursor.js'
import HasUpdate from "./HasUpdate.jsx"
import "../assets/main.css"
import EasterEggs, { DrSusEgg, FRASES_DR_SUS } from '../components/EasterEggs.jsx'
import { UserRound, LogIn, CalendarCheck, FlaskConical, ListOrdered, MonitorPlay, ChartColumn, Lock, CalendarRange, MapPin, X, Plus, Trash2 } from 'lucide-react'


//informações da versao
const patchNotesGreen = [
	"Novo: em Agendar coletas, botão \"Importar vários PDFs\" para agendar coletas de exames de vários dias de uma só vez",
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
	const [citySelectorOpen, setCitySelectorOpen] = useState(false)
	const [cities, setCities] = useState([])
	const [citiesLoading, setCitiesLoading] = useState(true)
	const [cityFormOpen, setCityFormOpen] = useState(false)
	const [cityForm, setCityForm] = useState({ nomeExibicao: '', endpoint: '' })
	const [citySaving, setCitySaving] = useState(false)
	const [cityDeletingId, setCityDeletingId] = useState('')
	const [cityBeingOpened, setCityBeingOpened] = useState('')
	const [citySelectorError, setCitySelectorError] = useState('')
	const cityDialogRef = useRef(null)
	const cityOpeningRef = useRef(false)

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
		try {
			const killswitch = await testForKillSwitch()
			if (killswitch.KillSwitch == true) {
				alert(killswitch.message || "Kill Switch foi ativada, contate o suporte.")
				window.electron.closeElectron()
				return
			}

			if (dados) await limparCache()
			setCitySelectorError('')
			setCitiesLoading(true)
			setCityFormOpen(false)
			setCityForm({ nomeExibicao: '', endpoint: '' })
			setCitySelectorOpen(true)
		} catch (error) {
			console.error('Não foi possível preparar a seleção de cidade:', error)
			alert('Não foi possível preparar o login. Tente novamente.')
		}
	}

	const selecionarCidade = async (cidade) => {
		cityOpeningRef.current = true
		setCityBeingOpened(cidade)
		setCitySelectorError('')

		try {
			await window.electron.selecionarCidade(cidade)
			setCitySelectorOpen(false)
			window.electron.openLoginPage()
		} catch (error) {
			console.error('Não foi possível selecionar a cidade:', error)
			setCitySelectorError('Não foi possível abrir o login nesta cidade. Tente novamente.')
		} finally {
			cityOpeningRef.current = false
			setCityBeingOpened('')
		}
	}

	const salvarCidade = async (event) => {
		event.preventDefault()
		setCitySaving(true)
		setCitySelectorError('')
		try {
			const cidade = await adicionarCidade(cityForm.nomeExibicao, cityForm.endpoint)
			setCities((currentCities) =>
				[...currentCities, cidade].sort((first, second) =>
					first.nomeExibicao.localeCompare(second.nomeExibicao, 'pt-BR')
				)
			)
			setCityForm({ nomeExibicao: '', endpoint: '' })
			setCityFormOpen(false)
		} catch (error) {
			console.error('Não foi possível salvar a cidade:', error)
			setCitySelectorError(error.message || 'Não foi possível salvar a cidade.')
		} finally {
			setCitySaving(false)
		}
	}

	const excluirCidade = async (cidade) => {
		if (cities.length <= 1) {
			setCitySelectorError('Mantenha ao menos uma cidade cadastrada.')
			return
		}
		if (!window.confirm(`Excluir ${cidade.nomeExibicao} da lista de cidades?`)) return

		setCityDeletingId(cidade.id)
		setCitySelectorError('')
		try {
			await removerCidade(cidade.id)
			setCities((currentCities) => currentCities.filter((item) => item.id !== cidade.id))
		} catch (error) {
			console.error('Não foi possível excluir a cidade:', error)
			setCitySelectorError('Não foi possível excluir a cidade. Tente novamente.')
		} finally {
			setCityDeletingId('')
		}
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

	useEffect(() => {
		if (!citySelectorOpen) return undefined

		let cancelled = false
		setCitiesLoading(true)
		setCitySelectorError('')

		getCidades()
			.then((loadedCities) => {
				if (!cancelled) setCities(loadedCities)
			})
			.catch((error) => {
				console.error('Não foi possível carregar as cidades do Firebase:', error)
				if (!cancelled) {
					setCitySelectorError('Não foi possível carregar as cidades. Verifique a conexão e tente novamente.')
				}
			})
			.finally(() => {
				if (!cancelled) setCitiesLoading(false)
			})

		return () => {
			cancelled = true
		}
	}, [citySelectorOpen])

	useEffect(() => {
		if (!citySelectorOpen) return undefined

		const previousFocus = document.activeElement
		cityDialogRef.current?.focus()
		const handleKeyDown = (event) => {
			if (event.key === 'Escape' && !cityOpeningRef.current) {
				setCitySelectorOpen(false)
				return
			}
			if (event.key !== 'Tab') return

			const buttons = cityDialogRef.current?.querySelectorAll('button:not(:disabled)')
			if (!buttons?.length) return
			const firstButton = buttons[0]
			const lastButton = buttons[buttons.length - 1]

			if (event.shiftKey && (document.activeElement === firstButton || document.activeElement === cityDialogRef.current)) {
				event.preventDefault()
				lastButton.focus()
			} else if (!event.shiftKey && document.activeElement === lastButton) {
				event.preventDefault()
				firstButton.focus()
			}
		}

		window.addEventListener('keydown', handleKeyDown)
		return () => {
			window.removeEventListener('keydown', handleKeyDown)
			if (typeof previousFocus?.focus === 'function') previousFocus.focus()
		}
	}, [citySelectorOpen])
	
	
	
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
								<button className="moduleTile vermelho" onClick={() => navigate('/Agenda')}>
									<span className="moduleIcon"><CalendarRange size={22} /></span>
									<strong>Bloquear Agendas</strong>
									<span className="moduleDesc">Estenda os bloqueios de horários de um profissional para o restante da agenda.</span>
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

			{citySelectorOpen && (
				<div className="citySelectorOverlay">
					<section
						className="citySelectorDialog"
						role="dialog"
						aria-modal="true"
						aria-labelledby="city-selector-title"
						aria-describedby="city-selector-description"
						aria-busy={Boolean(cityBeingOpened)}
						tabIndex={-1}
						ref={cityDialogRef}
					>
						<header className="citySelectorHeader">
							<span className="citySelectorIcon" aria-hidden="true">
								<MapPin size={22} />
							</span>
							<div>
								<h2 id="city-selector-title">Escolha uma cidade</h2>
								<p id="city-selector-description">
									O login será aberto no município selecionado.
								</p>
							</div>
							<button
								type="button"
								className="citySelectorAdd"
								aria-label="Adicionar cidade"
								onClick={() => {
									setCityForm({ nomeExibicao: '', endpoint: '' })
									setCityFormOpen((isOpen) => !isOpen)
									setCitySelectorError('')
								}}
								disabled={citiesLoading || Boolean(cityBeingOpened) || Boolean(citySaving) || Boolean(cityDeletingId)}
							>
								<Plus size={19} />
							</button>
							<button
								type="button"
								className="citySelectorClose"
								aria-label="Fechar seleção de cidade"
								onClick={() => setCitySelectorOpen(false)}
								disabled={Boolean(cityBeingOpened) || Boolean(citySaving) || Boolean(cityDeletingId)}
							>
								<X size={18} />
							</button>
						</header>

						{cityFormOpen && (
							<form className="citySelectorForm" onSubmit={salvarCidade}>
								<label>
									Nome da cidade
									<input
										type="text"
										value={cityForm.nomeExibicao}
										onChange={(event) => setCityForm((current) => ({ ...current, nomeExibicao: event.target.value }))}
										placeholder="Ex.: São Paulo"
										maxLength={80}
										required
										autoFocus
									/>
								</label>
								<label>
									Endpoint
									<input
										type="text"
										value={cityForm.endpoint}
										onChange={(event) => setCityForm((current) => ({ ...current, endpoint: event.target.value }))}
										placeholder="Ex.: saopaulo"
										maxLength={80}
										required
										pattern="[a-zA-Z0-9-]+"
										title="Use apenas letras, números e hífens."
									/>
								</label>
								<p className="citySelectorEndpointHint">
									A URL usará <code>/celere.{cityForm.endpoint || 'endpoint'}</code>
								</p>
								<div className="citySelectorFormActions">
									<button type="submit" className="citySelectorSave" disabled={citySaving || !cityForm.nomeExibicao.trim() || !cityForm.endpoint.trim()}>
										{citySaving ? 'Salvando...' : 'Salvar cidade'}
									</button>
									<button
										type="button"
										className="citySelectorFormCancel"
										onClick={() => {
											setCityFormOpen(false)
											setCitySelectorError('')
										}}
										disabled={citySaving}
									>
										Cancelar
									</button>
								</div>
							</form>
						)}

						<div className="citySelectorOptions">
							{citiesLoading ? (
								<p className="citySelectorMessage">Carregando cidades...</p>
							) : cities.length ? cities.map((cidade) => (
								<div className="citySelectorRow" key={cidade.id}>
									<button
										type="button"
										className="citySelectorOption"
										onClick={() => selecionarCidade(cidade.endpoint)}
										disabled={Boolean(cityBeingOpened) || Boolean(cityDeletingId) || citySaving}
									>
										<MapPin size={18} aria-hidden="true" />
										<span className="citySelectorOptionText">
											<strong>{cityBeingOpened === cidade.endpoint ? 'Abrindo login...' : cidade.nomeExibicao}</strong>
											<small>Endpoint: {cidade.endpoint}</small>
										</span>
									</button>
									<button
										type="button"
										className="citySelectorDelete"
										aria-label={`Excluir ${cidade.nomeExibicao}`}
										title={cities.length <= 1
											? 'Mantenha ao menos uma cidade cadastrada'
											: `Excluir ${cidade.nomeExibicao}`}
										onClick={() => excluirCidade(cidade)}
										disabled={cities.length <= 1 || Boolean(cityBeingOpened) || Boolean(cityDeletingId) || citySaving}
									>
										<Trash2 size={17} />
									</button>
								</div>
							)) : (
								<p className="citySelectorMessage">Nenhuma cidade cadastrada. Use + para adicionar uma.</p>
							)}
						</div>

						{cities.length === 1 && !citiesLoading && (
							<p className="citySelectorMessage">Mantenha pelo menos uma cidade cadastrada para continuar.</p>
						)}

						{citySelectorError && (
							<p className="citySelectorError" role="alert">{citySelectorError}</p>
						)}

						<button
							type="button"
							className="citySelectorCancel"
							onClick={() => setCitySelectorOpen(false)}
							disabled={Boolean(cityBeingOpened) || Boolean(citySaving) || Boolean(cityDeletingId)}
						>
							Cancelar
						</button>
					</section>
				</div>
			)}

		</div>
	)
}

export default Home



/// só anotando, o metode de buscar ids de profissional, sera pelo link,
///  consulta agenda, ao carregar a pagina ele da todos os profissionais com agendas criadas
/// e seus respectivos ids
/// ja usuarios, tera q ser pela pesquisa da recepcao
