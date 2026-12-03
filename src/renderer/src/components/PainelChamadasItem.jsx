

import '../assets/main.css'
import { motion } from 'motion/react'

export default function PainelChamadasItem({nome, sala, hora, keysend, test}){
    
    
    return(
        <motion.div
            className="painelChamadasItem"
            style={{ backgroundColor: keysend % 2 == 0 ? "#ffffff" : "#eef8f1" }}
            initial={{opacity: 0 }}
            animate={{opacity: 1 }}
            transition={{ duration: 0.8 }}
        >
            <span style={{width:"70%", alignItems:"start"}}>{nome}</span>
            <span style={{width:"15%", borderLeft:"1px solid #cfdbe8", height:"100%"}}>{sala}</span>
            <span style={{width:"15%", borderLeft:"1px solid #cfdbe8", height:"100%"}}>{hora}</span>
        </motion.div>
    )

}


