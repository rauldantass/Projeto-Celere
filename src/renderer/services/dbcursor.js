

import { addDoc, collection, deleteDoc, doc, getCountFromServer, getDoc, getDocs, limit, orderBy, query, setDoc, where } from "firebase/firestore";
import db from "./firebase"

const initialCities = [
    { nomeExibicao: "Embu das Artes", endpoint: "embudasartes" },
    { nomeExibicao: "Itapecerica da Serra", endpoint: "itapecericadaserra" },
]

async function getCidades() {
    const citiesCollection = collection(db, "cidades")
    let citiesSnapshot = await getDocs(citiesCollection)

    if (citiesSnapshot.empty) {
        await Promise.all(initialCities.map((city) =>
            setDoc(doc(db, "cidades", city.endpoint), city)
        ))
        citiesSnapshot = await getDocs(citiesCollection)
    }

    return citiesSnapshot.docs.map((cityDocument) => {
        const city = cityDocument.data()
        if (
            typeof city.nomeExibicao !== "string" ||
            typeof city.endpoint !== "string" ||
            !city.nomeExibicao.trim() ||
            city.nomeExibicao.length > 80 ||
            city.endpoint.length > 80 ||
            !/^[a-z0-9-]+$/.test(city.endpoint)
        ) {
            throw new Error(`Registro de cidade inválido (${cityDocument.id}).`)
        }

        return {
            id: cityDocument.id,
            nomeExibicao: city.nomeExibicao,
            endpoint: city.endpoint,
        }
    }).sort((first, second) =>
        first.nomeExibicao.localeCompare(second.nomeExibicao, "pt-BR")
    )
}

async function adicionarCidade(nomeExibicao, endpoint) {
    const nome = typeof nomeExibicao === "string" ? nomeExibicao.trim() : ""
    const slug = typeof endpoint === "string" ? endpoint.trim().toLowerCase() : ""

    if (!nome) {
        throw new Error("Informe o nome da cidade.")
    }
    if (nome.length > 80) {
        throw new Error("O nome da cidade deve ter no máximo 80 caracteres.")
    }
    if (slug.length > 80) {
        throw new Error("O endpoint deve ter no máximo 80 caracteres.")
    }
    if (slug.length > 80 || !/^[a-z0-9-]+$/.test(slug)) {
        throw new Error("O endpoint deve conter apenas letras minúsculas, números e hífens.")
    }

    const existingCities = await getDocs(collection(db, "cidades"))
    const duplicate = existingCities.docs.some((cityDocument) => {
        const city = cityDocument.data()
        return (
            (typeof city.endpoint === "string" && city.endpoint.toLowerCase() === slug) ||
            (typeof city.nomeExibicao === "string" &&
                city.nomeExibicao.trim().toLowerCase() === nome.toLowerCase())
        )
    })
    if (duplicate) {
        throw new Error("Já existe uma cidade com esse nome ou endpoint.")
    }

    const city = { nomeExibicao: nome, endpoint: slug }
    const newCity = await addDoc(collection(db, "cidades"), city)
    return { id: newCity.id, ...city }
}

async function removerCidade(id) {
    if (typeof id !== "string" || !id.trim()) {
        throw new Error("Identificador de cidade inválido.")
    }

    await deleteDoc(doc(db, "cidades", id))
}

async function definirUnidade(a, b){

    const q = query(collection(db, "unidades"), where("nome", "==", a));
    const result = await getDocs(q);

    if (result.empty) {
        const docRef = await addDoc(collection(db, "unidades"), {
            nome: a || '',
            unidade: b || '',
        })
    }

}


async function addRegister(unidade, quemAgendou, agendadoPara, tipoAcao, pacienteAgendado, horaAgendado) {
    const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    const data = new Date().toLocaleDateString('pt-BR');

    const docRef = await addDoc(collection(db, "agendamentos"), {
        unidade: unidade || '',
        quemAgendou: quemAgendou || '',
        agendadoPara: agendadoPara || '',
        pacienteAgendado: pacienteAgendado || '',
        tipoAcao: tipoAcao || '',
        data: data || '',
        hora: hora || '',
        createdAt: new Date().getTime(),
        horaAgendado: horaAgendado || '',
    })

    console.log("Document written with ID: ", docRef.id);
} 

async function getAllRegisters() {
    const registersQuery = query(
        collection(db, "agendamentos"),
        orderBy("createdAt", "desc"),
        limit(750)
    );
    const [querySnapshot, countSnapshot] = await Promise.all([
        getDocs(registersQuery),
        getCountFromServer(collection(db, "agendamentos"))
    ]);
    const agendamentos = [];
    querySnapshot.forEach((doc) => {
        agendamentos.push(doc.data());
    });
    return {
        registers: agendamentos,
        totalCount: countSnapshot.data().count
    };
}


async function testForKillSwitch(){
    const querySnapshot = await getDoc(doc(db, "KillSwitch", "KillSwitch"));
    const data = querySnapshot.data();
    return {
        KillSwitch: data?.KillSwitch,
        message: data?.message
    };
}


export { addRegister, getAllRegisters, testForKillSwitch, definirUnidade, getCidades, adicionarCidade, removerCidade }