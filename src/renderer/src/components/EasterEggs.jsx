import mel from "../assets/mel.png"
import pedro from '../assets/pedro.png'
import drsus from '../assets/drsus.png'

export const FRASES_DR_SUS = [
    "Eu tenho capacidade física e intelectual pra pegar qualquer mulher no mundo",
    "Meu avô criou o SUS",
    "Eu sou piloto de fuga",
    "Tu tem SUS graças ao Lula",
]

// Easter egg do Dr. SUS: aparece no lugar do texto do banner da home
export function DrSusEgg({ frase }) {
    return (
        <div className="drSusEgg">
            <img src={drsus} alt="Dr. SUS" draggable={false} />
            <p className="drSusFrase">“{frase}”</p>
        </div>
    )
}


export default function EasterEggs(props){
    const nome = props.nome || ""
    return(

        <>
        {/* //PEDRO CAMARA */}
            {
                nome?.toLowerCase().includes("pedro camara") && 
                <div style={{color:"white", display:"flex", justifyContent:"center", alignItems:"center", flexDirection:"row", height:"100%", width:"100%"}}>
                    <img src={mel} style={{height:200,width:200}}></img>
                    <p style={{fontSize:"81px"}}>♥</p>
                    <img src={pedro} style={{height:200,width:200}}></img>

                </div>
            }

            {
                nome?.toLowerCase().includes("lucas braga") && 
                <p style={{color:"white"}}>homem celere</p>
            }
        </>
    )
}