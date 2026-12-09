import { apiRequest, API_URL } from "./api.js";

// ==========================================
// 1. CONFIGURAÇÕES
// ==========================================

const LOGIN_URL = "./login.html";

const ROTA_USUARIO = "/user/me";
const ROTA_COMPONENTES = "/component/available";
const ROTA_RESERVAS = "/reservation/";

// ==========================================
// 2. ELEMENTOS DO HTML
// ==========================================

const elementos = {
    perfil: document.getElementById("perfilUsuario"),
    mensagem: document.getElementById("mensagemPainel"),
    busca: document.getElementById("buscaEquipamento"),
    corpoEquipamentos: document.getElementById("corpoEquipamentos"),
    listaReservas: document.getElementById("listaReservas"),
    corpoHistorico: document.getElementById("corpoHistorico"),
    formReserva: document.getElementById("formReserva"),
    erroReserva: document.getElementById("erroReserva"),
    btnEnviarReserva: document.getElementById("btnEnviarReserva")
};

const selectJustificativa = document.getElementById(
    "selectJustificativa"
);

const campoOutro = document.getElementById("campoOutro");

// ==========================================
// 3. VARIÁVEIS DE CONTROLE
// ==========================================

let equipamentos = [];
let reservas = [];

let filtroAtual = "todos";
let equipamentoSelecionado = null;
let enviandoReserva = false;

// ==========================================
// 4. FUNÇÕES AUXILIARES
// ==========================================

function no(tag, classe = "", texto = null) {

    const elemento = document.createElement(tag);

    if (classe) {
        elemento.className = classe;
    }

    if (texto !== null) {
        elemento.textContent = String(texto);
    }

    return elemento;
}

function normalizar(valor) {

    return String(valor ?? "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

// ==========================================
// 5. FORMATAÇÃO DO ESTOQUE
// ==========================================

function obterEstoqueTotal(item) {

    return item.quantity_total
        ?? item.total_quantity
        ?? null;
}

function formatarEstoque(item) {

    const disponivel = item.quantity ?? "—";

    const total = obterEstoqueTotal(item);

    return `${disponivel}/${total ?? "—"}`;
}

// ==========================================
// 6. FORMATAÇÃO DE DATAS
// ==========================================

function formatarData(valor) {

    if (!valor) {
        return "Não registrada";
    }

    const data = new Date(valor);

    if (Number.isNaN(data.getTime())) {
        return "Data inválida";
    }

    return data.toLocaleString("pt-BR");
}

function formatarDataCurta(valor) {

    if (!valor) {
        return "Não informada";
    }

    const data = new Date(valor);

    if (Number.isNaN(data.getTime())) {
        return "Data inválida";
    }

    return data.toLocaleDateString("pt-BR");
}

function calcularDiasRestantes(valor) {

    if (!valor) return null;

    const data = new Date(valor);

    if (Number.isNaN(data.getTime())) {
        return null;
    }

    const hoje = new Date();

    const inicioHoje = new Date(
        hoje.getFullYear(),
        hoje.getMonth(),
        hoje.getDate()
    );

    const dataPrevista = new Date(
        data.getFullYear(),
        data.getMonth(),
        data.getDate()
    );

    return Math.round(
        (dataPrevista - inicioHoje) / 86400000
    );
}

function textoPrazo(dias) {

    if (dias === null) {
        return "";
    }

    if (dias < 0) {
        return `Atrasada há ${Math.abs(dias)} dia(s)`;
    }

    if (dias === 0) {
        return "Devolução prevista para hoje";
    }

    return `${dias} dia(s) restante(s)`;
}

// ==========================================
// 7. BUSCAR EQUIPAMENTO DA RESERVA
// ==========================================

function buscarEquipamentoReserva(reserva) {

    if (!reserva) {
        return undefined;
    }

    const codigo = String(
        reserva.component_code ?? ""
    ).trim();

    // Priorizar código alfanumérico
    if (codigo) {

        const componente = equipamentos.find(item =>
            String(item.component_id ?? "").trim() === codigo
        );

        if (componente) {
            return componente;
        }
    }

    // Buscar pelo ID numérico do banco
    if (reserva.component_id != null) {

        return equipamentos.find(item =>
            item.id != null &&
            String(item.id) === String(reserva.component_id)
        );
    }

    return undefined;
}

function nomeEquipamento(reserva) {

    const componente = buscarEquipamentoReserva(reserva);

    return componente?.name
        || reserva?.component_name
        || `Equipamento código ${
            reserva?.component_code
            ?? reserva?.component_id
            ?? "não informado"
        }`;
}

function codigoEquipamento(reserva) {

    const componente = buscarEquipamentoReserva(reserva);

    return reserva?.component_code
        || componente?.component_id
        || reserva?.component_id
        || "Não informado";
}

// ==========================================
// 8. MENSAGENS E TRATAMENTO DE ERROS
// ==========================================

function mostrarMensagem(mensagem, tipo = "success") {

    elementos.mensagem.textContent = mensagem;

    elementos.mensagem.className =
        `alert alert-${tipo}`;
}

function tratarErro(erro, lugar = "painel") {

    console.error(`Erro no ${lugar}:`, erro);

    if (erro.status === 401) {

        sessionStorage.removeItem("access_token");

        window.location.replace(LOGIN_URL);

        return;
    }

    if (lugar === "reserva") {

        elementos.erroReserva.textContent =
            erro.message ||
            "Não foi possível criar a reserva.";

        elementos.erroReserva.classList.remove("d-none");

    } else {

        mostrarMensagem(
            erro.message ||
            "Não foi possível carregar os dados.",
            "danger"
        );
    }
}

function linhaVazia(texto, colunas) {

    const linha = no("tr");

    const td = no(
        "td",
        "text-center text-muted py-4",
        texto
    );

    td.colSpan = colunas;

    linha.append(td);

    return linha;
}

// ==========================================
// 9. STATUS DAS RESERVAS
// ==========================================

function badgeStatus(status) {

    const valor = String(
        status ?? "Não informado"
    );

    const normalizado = normalizar(valor);

    const cores = {

        // Confirmadas
        confirmed: "success",
        confirmado: "success",
        confirmada: "success",
        approved: "success",
        aprovado: "success",
        aprovada: "success",

        // Emprestadas
        borrowed: "primary",
        emprestado: "primary",
        emprestada: "primary",

        // Pendentes
        pending: "warning",
        pendente: "warning",
        reservado: "warning",
        reservada: "warning",

        // Atrasadas
        late: "danger",
        overdue: "danger",
        atrasado: "danger",
        atrasada: "danger",

        // Devolvidas
        returned: "secondary",
        devolvido: "secondary",
        devolvida: "secondary",

        // Devolvidas com atraso
        devolvido_atrasado: "warning text-dark",

        // Concluídas
        completed: "secondary",
        concluido: "secondary",
        concluida: "secondary",

        // Canceladas
        cancelled: "danger",
        canceled: "danger",
        cancelado: "danger",
        cancelada: "danger",

        // Recusadas
        rejected: "danger",
        rejeitado: "danger",
        rejeitada: "danger",
        refused: "danger",
        recusado: "danger",
        recusada: "danger",

        // Bloqueadas
        blocked: "danger",
        bloqueado: "danger",
        bloqueada: "danger"
    };

    return no(
        "span",
        `badge bg-${cores[normalizado] || "secondary"}`,

        normalizado === "devolvido_atrasado"
            ? "Devolvido com atraso"
            : valor
    );
}

// ==========================================
// 10. VERIFICAR RESERVAS FINALIZADAS
// ==========================================

function reservaFinalizada(reserva) {

    const statusFinalizados = new Set([

        "returned",
        "devolvido",
        "devolvida",
        "devolvido_atrasado",

        "completed",
        "concluido",
        "concluida",

        "cancelled",
        "canceled",
        "cancelado",
        "cancelada",

        "rejected",
        "rejeitado",
        "rejeitada",

        "refused",
        "recusado",
        "recusada"
    ]);

    return statusFinalizados.has(
        normalizar(reserva.status)
    );
}

// ==========================================
// 11. RENDERIZAR EQUIPAMENTOS
// ==========================================

function renderizarEquipamentos() {

    const termo = normalizar(
        elementos.busca.value
    );

    const visiveis = equipamentos.filter(item => {

        const disponivel = Number(item.quantity) > 0;

        const filtroOk =

            filtroAtual === "todos" ||

            (
                filtroAtual === "disponivel" &&
                disponivel
            );

        const textoBusca = normalizar(

            `${item.name ?? ""} ` +
            `${item.component_id ?? ""} ` +
            `${item.description ?? ""}`
        );

        return filtroOk && textoBusca.includes(termo);
    });

    elementos.corpoEquipamentos.replaceChildren();

    if (!visiveis.length) {

        elementos.corpoEquipamentos.append(

            linhaVazia(

                equipamentos.length

                    ? "Nenhum equipamento encontrado para essa busca/filtro."

                    : "Nenhum equipamento disponível na API.",

                4
            )
        );

        return;
    }

    for (const item of visiveis) {

        const disponivel = Number(item.quantity) > 0;

        const tr = no(
            "tr",
            disponivel ? "" : "table-warning"
        );

        // ==================================
        // NOME DO EQUIPAMENTO
        // ==================================

        const colNome = no("td", "ps-3");

        const btnDetalhes = no(

            "button",

            "btn btn-link text-decoration-none fw-bold p-0 text-start",

            `🔍 ${item.name}`
        );

        btnDetalhes.type = "button";

        // Abrir detalhes do equipamento selecionado
        btnDetalhes.addEventListener("click", evento => {

            evento.preventDefault();

            abrirDetalhes(item);
        });

        colNome.append(

            btnDetalhes,

            no("br"),

            no(
                "small",
                "text-muted",

                `Código: ${item.component_id} | ${
                    item.description || "Sem descrição"
                }`
            )
        );

        // ==================================
        // STATUS DO EQUIPAMENTO
        // ==================================

        const colStatus = no("td");

        colStatus.append(

            no(
                "span",

                `badge bg-${
                    disponivel ? "success" : "secondary"
                }`,

                disponivel
                    ? "Disponível"
                    : "Sem estoque"
            )
        );

        // ==================================
        // ESTOQUE DISPONÍVEL / TOTAL
        // ==================================

        const colEstoque = no(
            "td",
            "fw-semibold",
            formatarEstoque(item)
        );

        colEstoque.title =
            "Quantidade disponível / quantidade total";

        // ==================================
        // BOTÃO RESERVAR
        // ==================================

        const colAcao = no(
            "td",
            "pe-3 text-end"
        );

        const btnReserva = no(
            "button",
            "btn btn-primary btn-sm px-3",
            "Reservar"
        );

        btnReserva.type = "button";

        btnReserva.disabled = !disponivel;

        btnReserva.addEventListener("click", () => {

            abrirReserva(item);
        });

        colAcao.append(btnReserva);

        tr.append(
            colNome,
            colStatus,
            colEstoque,
            colAcao
        );

        elementos.corpoEquipamentos.append(tr);
    }
}

// ==========================================
// 12. RENDERIZAR RESERVAS ATIVAS
// ==========================================

function renderizarReservasAtivas(ordenadas) {

    elementos.listaReservas.replaceChildren();

    // Excluir recusadas, devolvidas e canceladas
    const reservasAtivas = ordenadas.filter(

        reserva => !reservaFinalizada(reserva)
    );

    if (!reservasAtivas.length) {

        elementos.listaReservas.append(

            no(
                "li",
                "list-group-item text-muted small",
                "Nenhuma reserva ativa no momento."
            )
        );

        return;
    }

    for (const reserva of reservasAtivas) {

        const li = no(
            "li",
            "list-group-item"
        );

        const codigo = no(
            "small",
            "text-muted d-block",
            `Código: ${codigoEquipamento(reserva)}`
        );

        const nome = no(
            "strong",
            "",
            nomeEquipamento(reserva)
        );

        const status = badgeStatus(
            reserva.status
        );

        status.classList.add("mt-1");

        const data = reserva.expected_return_date;

        const dias = calcularDiasRestantes(data);

        const devolucao = no(
            "small",
            "d-block mt-2",
            `Devolução: ${formatarDataCurta(data)}`
        );

        const prazo = no(

            "small",

            dias !== null && dias <= 1

                ? "d-block text-danger fw-bold"

                : "d-block text-muted",

            textoPrazo(dias)
        );

        li.append(
            codigo,
            nome,
            no("br"),
            status,
            devolucao,
            prazo
        );

        elementos.listaReservas.append(li);
    }
}

// ==========================================
// 13. RENDERIZAR HISTÓRICO
// ==========================================

function renderizarHistorico(ordenadas) {

    elementos.corpoHistorico.replaceChildren();

    if (!ordenadas.length) {

        elementos.corpoHistorico.append(

            linhaVazia(
                "Nenhuma reserva registrada.",
                4
            )
        );

        return;
    }

    for (const reserva of ordenadas) {

        const tr = no("tr");

        // ==================================
        // EQUIPAMENTO
        // ==================================

        const colNome = no("td", "ps-4");

        colNome.append(

            no(
                "strong",
                "",
                nomeEquipamento(reserva)
            ),

            no("br"),

            no(
                "small",
                "text-muted",

                `Reserva #${reserva.id} | ${
                    reserva.quantity
                } un.`
            )
        );

        // ==================================
        // DATA DE REGISTRO
        // ==================================

        const colRetirada = no(
            "td",
            "",
            formatarData(reserva.loan_date)
        );

        // ==================================
        // DATA DA DEVOLUÇÃO
        // ==================================

        const devolucao = reserva.return_date

            ? formatarData(
                reserva.return_date
            )

            : reserva.expected_return_date

                ? `Prevista: ${formatarDataCurta(
                    reserva.expected_return_date
                )}`

                : "Não informada";

                const colDevolucao = no(
                    "td",

                    normalizar(reserva.status) === "devolvido_atrasado"
                        ? "text-danger fw-bold"
                        : "",

                    devolucao
                );

        // ==================================
        // STATUS
        // ==================================

        const colStatus = no(
            "td",
            "pe-4 text-end"
        );

        colStatus.append(
            badgeStatus(reserva.status)
        );

        tr.append(
            colNome,
            colRetirada,
            colDevolucao,
            colStatus
        );

        elementos.corpoHistorico.append(tr);
    }
}

// ==========================================
// 14. RENDERIZAR TODAS AS RESERVAS
// ==========================================

function renderizarReservas() {

    const ordenadas = [...reservas].sort((a, b) => {

        const dataA = new Date(
            a.loan_date ?? a.created_at ?? 0
        ).getTime();

        const dataB = new Date(
            b.loan_date ?? b.created_at ?? 0
        ).getTime();

        return (dataB || 0) - (dataA || 0);
    });

    // Somente reservas não finalizadas
    renderizarReservasAtivas(ordenadas);

    // Todas as reservas no histórico
    renderizarHistorico(ordenadas);
}

// ==========================================
// 15. IDENTIFICAR MODAL DE DETALHES
// ==========================================

function obterModalDetalhes() {

    const modais = Array.from(
        document.querySelectorAll('[id="modalDetalhes"]')
    );

    if (!modais.length) {

        console.error(
            "Modal modalDetalhes não encontrado."
        );

        return null;
    }

    if (modais.length > 1) {

        console.warn(
            "Existem modais com o ID modalDetalhes duplicado."
        );
    }

    // Verificar se o modal possui os campos necessários
    const modaisValidos = modais.filter(modal =>

        modal.querySelector("#detalhesNome") &&
        modal.querySelector("#detalhesCodigo") &&
        modal.querySelector("#detalhesDescricao") &&
        modal.querySelector("#detalhesEstoque") &&
        modal.querySelector("#btnDetalhesReservar") &&
        modal.querySelector(".modal-body")
    );

    // Priorizar o modal que possui os elementos de imagem
    return modaisValidos.find(modal =>

        modal.querySelector("#detalhesImagem") &&
        modal.querySelector("#detalhesSemImagem")

    ) || modaisValidos[0] || null;
}

const modalDetalhesEl = obterModalDetalhes();

// ==========================================
// 16. CRIAR ELEMENTOS DA IMAGEM
// ==========================================

function prepararElementosImagem(modal) {

    const modalBody = modal.querySelector(".modal-body");

    let imagem = modal.querySelector(
        "#detalhesImagem"
    );

    let semImagem = modal.querySelector(
        "#detalhesSemImagem"
    );

    // Se os elementos já existem, utilizar os existentes
    if (imagem && semImagem) {

        return {
            imagem,
            semImagem
        };
    }

    // Criar container da fotografia
    const container = no(
        "div",
        "text-center mb-3"
    );

    // Criar imagem, caso não exista
    if (!imagem) {

        imagem = no(
            "img",
            "img-fluid rounded border shadow-sm d-none"
        );

        imagem.id = "detalhesImagem";

        imagem.alt = "Fotografia do equipamento";
    }

    imagem.style.width = "100%";
    imagem.style.maxWidth = "400px";
    imagem.style.height = "250px";
    imagem.style.objectFit = "contain";

    // Criar mensagem de ausência de fotografia
    if (!semImagem) {

        semImagem = no(
            "div",
            "text-muted small border rounded py-4"
        );

        semImagem.id = "detalhesSemImagem";

        semImagem.textContent =
            "📷 Sem foto cadastrada";
    }

    // Remover mensagem estática do HTML antigo
    const mensagemAntiga = Array.from(
        modalBody.children
    ).find(elemento =>

        elemento !== imagem &&
        elemento !== semImagem &&
        !elemento.contains(imagem) &&
        !elemento.contains(semImagem) &&

        normalizar(elemento.textContent) ===
            "sem foto cadastrada"
    );

    if (mensagemAntiga) {
        mensagemAntiga.remove();
    }

    container.append(
        imagem,
        semImagem
    );

    modalBody.prepend(container);

    return {
        imagem,
        semImagem
    };
}

// ==========================================
// 17. CARREGAR IMAGEM DO EQUIPAMENTO
// ==========================================

function carregarImagemEquipamento(item, modal) {

    const { imagem, semImagem } =
        prepararElementosImagem(modal);

    // Limpar os eventos anteriores
    imagem.onload = null;
    imagem.onerror = null;

    // Limpar a fotografia anterior
    imagem.removeAttribute("src");

    imagem.classList.add("d-none");

    semImagem.classList.remove("d-none");

    semImagem.textContent =
        "📷 Sem foto cadastrada";

    // Verificar se o equipamento possui fotografia
    if (!item.image_url) {

        console.warn(
            "Equipamento sem image_url:",
            item.component_id
        );

        return;
    }

    try {

        // Montar URL utilizando endereço do backend
        const urlImagem = new URL(
            item.image_url,
            API_URL
        );

        // Permitir somente imagens do próprio backend
        if (

            urlImagem.origin !==
            new URL(API_URL).origin ||

            !["http:", "https:"].includes(
                urlImagem.protocol
            )

        ) {

            throw new Error(
                "URL da imagem inválida."
            );
        }

        imagem.alt =
            `Fotografia de ${item.name}`;

        semImagem.textContent =
            "Carregando fotografia...";


        // ==================================
        // IMAGEM CARREGADA COM SUCESSO
        // ==================================

        imagem.onload = () => {

            imagem.classList.remove("d-none");

            semImagem.classList.add("d-none");
        };

        // ==================================
        // ERRO AO CARREGAR IMAGEM
        // ==================================

        imagem.onerror = () => {

            imagem.classList.add("d-none");

            semImagem.classList.remove("d-none");

            semImagem.textContent =
                "Não foi possível carregar a fotografia.";

            console.error(
                "Erro ao carregar imagem:",
                urlImagem.href
            );
        };

        imagem.src = urlImagem.href;

    } catch (erro) {

        console.error(
            "Erro ao processar imagem:",
            erro
        );

        imagem.classList.add("d-none");

        semImagem.classList.remove("d-none");

        semImagem.textContent =
            "Fotografia indisponível.";
    }
}

// ==========================================
// 18. ABRIR MODAL DE DETALHES
// ==========================================

function abrirDetalhes(item) {

    if (!item) {

        mostrarMensagem(
            "Equipamento não encontrado.",
            "danger"
        );

        return;
    }

    if (!modalDetalhesEl) {

        mostrarMensagem(
            "Modal de detalhes não encontrado ou incompleto.",
            "danger"
        );

        return;
    }

    equipamentoSelecionado = item;

    // Buscar elementos dentro do próprio modal
    const nome = modalDetalhesEl.querySelector(
        "#detalhesNome"
    );

    const codigo = modalDetalhesEl.querySelector(
        "#detalhesCodigo"
    );

    const descricao = modalDetalhesEl.querySelector(
        "#detalhesDescricao"
    );

    const estoque = modalDetalhesEl.querySelector(
        "#detalhesEstoque"
    );

    const btnReservar = modalDetalhesEl.querySelector(
        "#btnDetalhesReservar"
    );

    // ==================================
    // PREENCHER DADOS DO EQUIPAMENTO
    // ==================================

    nome.textContent =
        item.name || "Sem nome cadastrado";

    codigo.textContent =
        `Código: ${item.component_id ?? "—"}`;

    descricao.textContent =
        item.description || "Sem descrição cadastrada";

    estoque.textContent =
        formatarEstoque(item);

    // ==================================
    // CARREGAR FOTOGRAFIA
    // ==================================

    try {

        carregarImagemEquipamento(
            item,
            modalDetalhesEl
        );

    } catch (erro) {

        console.error(
            "Erro ao carregar fotografia:",
            erro
        );
    }

    // ==================================
    // CONTROLAR BOTÃO DE RESERVA
    // ==================================

    btnReservar.disabled =
        !(Number(item.quantity) > 0);

    // ==================================
    // ABRIR O MESMO MODAL PREENCHIDO
    // ==================================

    const modal = bootstrap.Modal.getOrCreateInstance(
        modalDetalhesEl
    );

    modal.show();
}

// ==========================================
// 19. PREENCHER MODAL DE RESERVA
// ==========================================

function preencherModalReserva(item) {

    equipamentoSelecionado = item;

    elementos.formReserva.reset();

    campoOutro.classList.add("d-none");

    campoOutro.required = false;

    // Data mínima no fuso horário local
    const agora = new Date();

    const localAgora = new Date(

        agora.getTime() -

        agora.getTimezoneOffset() * 60000
    );

    document.getElementById(
        "dataDevolucao"
    ).min = localAgora.toISOString().slice(0, 16);

    // Código alfanumérico
    document.getElementById(
        "reservaEquipamentoId"
    ).value = item.component_id;

    // Nome do equipamento
    document.getElementById(
        "reservaEquipamentoNome"
    ).textContent = item.name;

    // Quantidade
    const qtd = document.getElementById(
        "reservaQuantidade"
    );

    qtd.value = "1";

    qtd.max = String(
        Math.max(
            0,
            Number(item.quantity)
        )
    );

    // Estoque disponível / total
    document.getElementById(
        "textoEstoqueReserva"
    ).textContent =
        `Disponíveis: ${formatarEstoque(item)} unidade(s)`;

    // Limpar mensagens
    elementos.erroReserva.classList.add("d-none");

    elementos.erroReserva.textContent = "";
}

// ==========================================
// 20. ABRIR MODAL DE RESERVA
// ==========================================

function abrirReserva(item) {

    if (!(Number(item.quantity) > 0)) {

        mostrarMensagem(
            "Este equipamento não possui estoque disponível.",
            "warning"
        );

        return;
    }

    preencherModalReserva(item);

    const modal = bootstrap.Modal.getOrCreateInstance(
        document.getElementById("modalReserva")
    );

    modal.show();
}

// ==========================================
// 21. ATUALIZAR DADOS DO BACKEND
// ==========================================

async function atualizarDados() {

    const [componentes, minhasReservas] =

        await Promise.all([

            apiRequest(ROTA_COMPONENTES),

            apiRequest(ROTA_RESERVAS)

        ]);

    if (

        !Array.isArray(componentes) ||

        !Array.isArray(minhasReservas)

    ) {

        throw new Error(
            "Formato inesperado na resposta de equipamentos ou reservas."
        );
    }

    equipamentos = componentes;

    reservas = minhasReservas;



    renderizarEquipamentos();

    renderizarReservas();
}

// ==========================================
// 22. FILTRO DE BUSCA
// ==========================================

elementos.busca.addEventListener(

    "input",

    renderizarEquipamentos
);

// ==========================================
// 23. FILTROS DE EQUIPAMENTOS
// ==========================================

document.querySelectorAll(

    ".filtro-chip:not(:disabled)"

).forEach(btn => {

    btn.addEventListener("click", () => {

        filtroAtual = btn.dataset.filtro;

        document.querySelectorAll(

            ".filtro-chip:not(:disabled)"

        ).forEach(b => {

            b.classList.remove(
                "active",
                "btn-primary"
            );

            b.classList.add(
                "btn-outline-secondary"
            );
        });

        btn.classList.remove(
            "btn-outline-secondary"
        );

        btn.classList.add(
            "active",
            "btn-primary"
        );

        renderizarEquipamentos();
    });
});

// ==========================================
// 24. ENCERRAR SESSÃO
// ==========================================

document.getElementById(

    "btnSair"

).addEventListener("click", () => {

    sessionStorage.removeItem("access_token");

    window.location.replace(LOGIN_URL);
});

// ==========================================
// 25. RESERVAR PELO MODAL DE DETALHES
// ==========================================

if (modalDetalhesEl) {

    const btnDetalhesReservar =
        modalDetalhesEl.querySelector(
            "#btnDetalhesReservar"
        );

    btnDetalhesReservar.addEventListener("click", () => {

        if (!equipamentoSelecionado) {
            return;
        }

        const item = equipamentoSelecionado;

        if (!(Number(item.quantity) > 0)) {
            return;
        }

        // Aguardar fechamento do modal de detalhes
        modalDetalhesEl.addEventListener(

            "hidden.bs.modal",

            () => abrirReserva(item),

            { once: true }
        );

        bootstrap.Modal.getOrCreateInstance(
            modalDetalhesEl
        ).hide();
    });
}

// ==========================================
// 26. CAMPO DE JUSTIFICATIVA
// ==========================================

selectJustificativa.addEventListener(

    "change",

    () => {

        const outro =
            selectJustificativa.value === "outro";

        campoOutro.classList.toggle(
            "d-none",
            !outro
        );

        campoOutro.required = outro;

        if (!outro) {

            campoOutro.value = "";
        }
    }
);

// ==========================================
// 27. ENVIAR RESERVA
// ==========================================

elementos.formReserva.addEventListener(

    "submit",

    async evento => {

        evento.preventDefault();

        if (enviandoReserva) {
            return;
        }

        if (!equipamentoSelecionado) {

            tratarErro(

                new Error(
                    "Nenhum equipamento selecionado."
                ),

                "reserva"
            );

            return;
        }

        // ==================================
        // VALIDAR QUANTIDADE
        // ==================================

        const quantidade = Number(

            document.getElementById(
                "reservaQuantidade"
            ).value
        );

        if (

            !Number.isInteger(quantidade) ||

            quantidade < 1 ||

            quantidade >
                Number(equipamentoSelecionado.quantity)

        ) {

            tratarErro(

                new Error(
                    "Informe uma quantidade válida dentro do estoque disponível."
                ),

                "reserva"
            );

            return;
        }

        // ==================================
        // VALIDAR DATA DE DEVOLUÇÃO
        // ==================================

        const valorData = document.getElementById(
            "dataDevolucao"
        ).value;

        const dataPrevista = new Date(`${valorData}-04:00`);

        if (

            !valorData ||

            Number.isNaN(
                dataPrevista.getTime()
            ) ||

            dataPrevista <= new Date()

        ) {

            tratarErro(

                new Error(
                    "Informe uma data futura válida para a devolução."
                ),

                "reserva"
            );

            return;
        }

        // ==================================
        // VALIDAR JUSTIFICATIVA
        // ==================================

        const justificativa =
            selectJustificativa.value;

        const motivoOutro =
            campoOutro.value.trim();

        const observacoes = document.getElementById(
            "observacoes"
        ).value.trim();

        if (!justificativa) {

            tratarErro(

                new Error(
                    "Selecione uma justificativa de uso."
                ),

                "reserva"
            );

            return;
        }

        if (

            justificativa === "outro" &&

            !motivoOutro

        ) {

            tratarErro(

                new Error(
                    "Especifique o motivo da reserva."
                ),

                "reserva"
            );

            return;
        }

        // ==================================
        // MONTAR OBSERVAÇÕES
        // ==================================

        const obsFinal = justificativa === "outro"

            ? [

                `Motivo: ${motivoOutro}`,

                observacoes

            ].filter(Boolean).join("\n")

            : observacoes;

        // ==================================
        // MONTAR OBJETO DA RESERVA
        // ==================================

        const dadosReserva = {

            component_id: String(
                equipamentoSelecionado.component_id
            ),

            quantity: quantidade,

            expected_return_date:
                `${valorData}-04:00`,

            justificativa: justificativa,

            obs: obsFinal || null
        };


        // ==================================
        // BLOQUEAR ENVIO DUPLICADO
        // ==================================

        enviandoReserva = true;

        elementos.btnEnviarReserva.disabled = true;

        elementos.btnEnviarReserva.textContent =
            "ENVIANDO...";

        elementos.erroReserva.classList.add("d-none");

        elementos.erroReserva.textContent = "";

        try {

            // ==================================
            // ENVIAR PARA O FASTAPI
            // ==================================

            const reserva = await apiRequest(

                ROTA_RESERVAS,

                {

                    method: "POST",

                    body: JSON.stringify(dadosReserva)
                }
            );

            console.log(
                "Reserva criada:",
                reserva
            );

            // ==================================
            // LIMPAR FORMULÁRIO
            // ==================================

            elementos.formReserva.reset();

            campoOutro.classList.add("d-none");

            campoOutro.required = false;

            // ==================================
            // FECHAR MODAL
            // ==================================

            bootstrap.Modal.getOrCreateInstance(

                document.getElementById("modalReserva")

            ).hide();

            equipamentoSelecionado = null;

            // ==================================
            // MENSAGEM DE SUCESSO
            // ==================================

            mostrarMensagem(

                `Solicitação enviada! Reserva #${
                    reserva?.id ?? "criada"
                }. Confira o status em Minhas Reservas.`,

                "success"
            );

            // ==================================
            // ATUALIZAR LISTAS
            // ==================================

            try {

                await atualizarDados();

            } catch (erro) {

                console.error(
                    "Erro ao atualizar listas:",
                    erro
                );

                mostrarMensagem(

                    "Reserva enviada, mas não foi possível atualizar as listas.",

                    "warning"
                );
            }

        } catch (erro) {

            tratarErro(
                erro,
                "reserva"
            );

        } finally {

            enviandoReserva = false;

            elementos.btnEnviarReserva.disabled = false;

            elementos.btnEnviarReserva.textContent =
                "Enviar Solicitação";
        }
    }
);

// ==========================================
// 28. INICIALIZAÇÃO DO PAINEL
// ==========================================

async function iniciar() {

    const token = sessionStorage.getItem(
        "access_token"
    );

    if (!token) {

        window.location.replace(LOGIN_URL);

        return;
    }

    try {

        // Consultar usuário autenticado
        const usuario = await apiRequest(
            ROTA_USUARIO
        );


        // Verificar usuário ativo
        if (!usuario?.is_active) {

            sessionStorage.removeItem(
                "access_token"
            );

            window.location.replace(LOGIN_URL);

            return;
        }

        // Identificar perfil
        const perfis = {

            user: "Aluno",

            control: "Controle",

            admin: "Administrador"
        };

        elementos.perfil.textContent =

            `${usuario.name} | Perfil: ${
                perfis[usuario.role] || usuario.role
            }`;

        // Carregar equipamentos e reservas
        await atualizarDados();

    } catch (erro) {

        tratarErro(erro);
    }
}

// ==========================================
// 29. EXECUTAR PAINEL
// ==========================================

iniciar();