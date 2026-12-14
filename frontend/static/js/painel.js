import { apiRequest, API_URL } from "./api.js";

// ==========================================
// 1. CONFIGURAÇÕES
// ==========================================

const LOGIN_URL = "./login.html";

const ROTA_USUARIO = "/user/me";
const ROTA_COMPONENTES = "/component/available";
const ROTA_RESERVAS = "/reservation/";
const ROTA_FILA = "/fila/";

const INTERVALO_ATUALIZACAO = 30000;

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

const selectJustificativa = document.getElementById("selectJustificativa");
const campoOutro = document.getElementById("campoOutro");

// ==========================================
// 3. VARIÁVEIS DE CONTROLE
// ==========================================

let equipamentos = [];
let reservas = [];
let filas = [];

let filaCarregada = false;
let erroFila = "";

let filtroAtual = "todos";
let equipamentoSelecionado = null;

let modoSolicitacao = "reserva";
let enviandoReserva = false;

let versaoAtualizacao = 0;
let atualizandoDados = 0;

const cancelamentosEmAndamento = new Set();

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
// 6. VERIFICAR FILA DE ESPERA
// ==========================================

function minhaFilaAtiva(item) {

    return filas.find(fila =>

        normalizar(fila.status) === "aguardando" &&

        String(fila.component_code) ===
        String(item.component_id)
    );
}

function totalFila(item) {

    const valor = item.fila_total;

    if (valor == null || valor === "") {
        return null;
    }

    const total = Number(valor);

    return Number.isInteger(total) && total >= 0
        ? total
        : null;
}

function acoesEquipamento(item) {

    const estoque = Number(item.quantity);

    const total = Number(obterEstoqueTotal(item));

    const minhaFila = minhaFilaAtiva(item);

    const pessoas = totalFila(item);

    const temFila = pessoas > 0 || Boolean(minhaFila);

    const ativo = item.is_active !== false && total > 0;

    return {

        minhaFila,

        pessoas,

        temFila,

        reservar: ativo && estoque > 0 && !temFila,

        entrar: ativo &&
            filaCarregada &&
            !minhaFila &&
            (
                estoque < total ||
                temFila ||
                pessoas === null
            )
    };
}

// ==========================================
// 7. FORMATAÇÃO DE DATAS
// ==========================================

function interpretarData(valor) {

    if (
        typeof valor === "string" &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(valor)
    ) {

        return new Date(`${valor}-04:00`);
    }

    return new Date(valor);
}

function formatarData(valor) {

    if (!valor) {
        return "Não registrada";
    }

    const data = interpretarData(valor);

    if (Number.isNaN(data.getTime())) {
        return "Data inválida";
    }

    return data.toLocaleString("pt-BR", {

        timeZone: "America/Manaus"
    });
}

function formatarDataCurta(valor) {

    if (!valor) {
        return "Não informada";
    }

    const data = interpretarData(valor);

    if (Number.isNaN(data.getTime())) {
        return "Data inválida";
    }

    return data.toLocaleDateString("pt-BR", {

        timeZone: "America/Manaus"
    });
}

function calcularDiasRestantes(valor) {

    if (!valor) return null;

    const data = interpretarData(valor);

    if (Number.isNaN(data.getTime())) {
        return null;
    }

    const diaManaus = instante => Math.floor(

        (instante.getTime() - 4 * 60 * 60 * 1000) /
        86400000
    );

    return diaManaus(data) - diaManaus(new Date());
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
// 8. BUSCAR EQUIPAMENTO DA RESERVA
// ==========================================

function buscarEquipamentoReserva(reserva) {

    if (!reserva) {
        return undefined;
    }

    const codigo = String(
        reserva.component_code ?? ""
    ).trim();

    if (codigo) {

        const componente = equipamentos.find(item =>

            String(item.component_id ?? "").trim() === codigo
        );

        if (componente) {
            return componente;
        }
    }

    if (reserva.component_id != null) {

        return equipamentos.find(item =>

            item.id != null &&

            String(item.id) ===
            String(reserva.component_id)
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
// 9. MENSAGENS E TRATAMENTO DE ERROS
// ==========================================

function mostrarMensagem(mensagem, tipo = "success") {

    elementos.mensagem.textContent = mensagem;

    elementos.mensagem.className = `alert alert-${tipo}`;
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
// 10. STATUS DAS RESERVAS E FILAS
// ==========================================

function badgeStatus(status) {

    const valor = String(status ?? "Não informado");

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

        // Fila de espera
        aguardando: "warning text-dark",
        convertido: "success",
        expirado: "secondary",

        // Bloqueadas
        blocked: "danger",
        bloqueado: "danger",
        bloqueada: "danger"
    };

    const nomes = {

        devolvido_atrasado: "Devolvido com atraso",

        aguardando: "Aguardando disponibilidade",

        convertido: "Convertido em reserva",

        cancelado: "Cancelado",

        expirado: "Expirado"
    };

    return no(

        "span",

        `badge bg-${cores[normalizado] || "secondary"}`,

        nomes[normalizado] || valor
    );
}

// ==========================================
// 11. VERIFICAR RESERVAS FINALIZADAS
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
// 12. RENDERIZAR EQUIPAMENTOS
// ==========================================

function renderizarEquipamentos() {

    const termo = normalizar(elementos.busca.value);

    const visiveis = equipamentos.filter(item => {

        const disponivel = acoesEquipamento(item).reservar;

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

        const acoes = acoesEquipamento(item);

        const disponivel = acoes.reservar;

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

        const statusEquipamento = item.is_active === false

            ? "Inativo"

            : acoes.temFila

                ? "Fila de espera"

                : disponivel

                    ? "Disponível"

                    : "Sem estoque";

        colStatus.append(

            no(

                "span",

                `badge bg-${
                    acoes.temFila
                        ? "warning text-dark"
                        : disponivel
                            ? "success"
                            : "secondary"
                }`,

                statusEquipamento
            )
        );

        // Quantidade de pessoas na fila

        if (acoes.pessoas !== null && acoes.pessoas > 0) {

            colStatus.append(

                no(

                    "small",

                    "d-block text-muted mt-1",

                    `${acoes.pessoas} pessoa(s) na fila`
                )
            );
        }

        // Posição do usuário na fila

        if (acoes.minhaFila) {

            colStatus.append(

                no(

                    "small",

                    "d-block fw-semibold mt-1",

                    acoes.minhaFila.posicao == null

                        ? "Você está na fila"

                        : `Sua posição: ${acoes.minhaFila.posicao}º`
                )
            );
        }

        // ==================================
        // ESTOQUE
        // ==================================

        const colEstoque = no(

            "td",

            "fw-semibold",

            formatarEstoque(item)
        );

        colEstoque.title =
            "Quantidade disponível / quantidade total";

        // ==================================
        // AÇÕES
        // ==================================

        const colAcao = no(
            "td",
            "pe-3 text-end"
        );

        const grupoAcoes = no(

            "div",

            "d-flex flex-wrap gap-2 justify-content-end"
        );

        // Botão de reserva normal

        if (acoes.reservar) {

            const btnReserva = no(

                "button",

                "btn btn-primary btn-sm px-3",

                "Reservar"
            );

            btnReserva.type = "button";

            btnReserva.addEventListener("click", () => {

                abrirReserva(item, "reserva");
            });

            grupoAcoes.append(btnReserva);
        }

        // Botão para entrar na fila

        if (acoes.entrar) {

            const btnFila = no(

                "button",

                "btn btn-warning btn-sm px-3",

                "Entrar na fila"
            );

            btnFila.type = "button";

            btnFila.addEventListener("click", () => {

                abrirReserva(item, "fila");
            });

            grupoAcoes.append(btnFila);
        }

        // Equipamento indisponível

        if (!acoes.reservar && !acoes.entrar) {

            const indisponivel = no(

                "button",

                "btn btn-outline-secondary btn-sm",

                acoes.minhaFila
                    ? "Na fila"
                    : "Indisponível"
            );

            indisponivel.type = "button";

            indisponivel.disabled = true;

            grupoAcoes.append(indisponivel);
        }

        colAcao.append(grupoAcoes);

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
// 13. RENDERIZAR RESERVAS ATIVAS
// ==========================================

function renderizarReservasAtivas(ordenadas) {

    elementos.listaReservas.replaceChildren();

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

        const li = no("li", "list-group-item");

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

        const status = badgeStatus(reserva.status);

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
// 14. CRIAR PAINEL DA FILA DE ESPERA
// ==========================================

function prepararPainelFila() {

    let lista = document.getElementById("listaFilaEspera");

    if (lista) return lista;

    const card = no(

        "section",

        "card shadow-sm border-0 mt-3"
    );

    card.id = "cardFilaEspera";

    const cabecalho = no(

        "div",

        "card-header bg-warning text-dark fw-bold d-flex align-items-center justify-content-between gap-2"
    );

    cabecalho.append(

        no("span", "", "Minha fila de espera")
    );

    const atualizar = no(

        "button",

        "btn btn-sm btn-outline-dark",

        "Atualizar"
    );

    atualizar.type = "button";

    atualizar.addEventListener("click", async () => {

        atualizar.disabled = true;

        try {

            await atualizarDados();

        } catch (erro) {

            tratarErro(erro);

        } finally {

            atualizar.disabled = false;
        }
    });

    cabecalho.append(atualizar);

    lista = no(

        "ul",

        "list-group list-group-flush"
    );

    lista.id = "listaFilaEspera";

    lista.setAttribute("aria-live", "polite");

    lista.append(

        no(

            "li",

            "list-group-item small text-muted",

            "Carregando fila..."
        )
    );

    card.append(cabecalho, lista);

    const cardReservas = elementos.listaReservas.closest(".card");

    (cardReservas || elementos.listaReservas).after(card);

    return lista;
}

const listaFilaEspera = prepararPainelFila();

// ==========================================
// 15. RENDERIZAR FILA DE ESPERA
// ==========================================

function renderizarFila() {

    listaFilaEspera.replaceChildren();

    if (!filaCarregada) {

        listaFilaEspera.append(

            no(

                "li",

                "list-group-item small text-danger",

                erroFila ||
                "Não foi possível consultar a fila."
            )
        );

        return;
    }

    const ativas = filas.filter(

        fila => normalizar(fila.status) === "aguardando"
    );

    const historico = filas.filter(

        fila => normalizar(fila.status) !== "aguardando"
    );

    if (!ativas.length) {

        listaFilaEspera.append(

            no(

                "li",

                "list-group-item small text-muted",

                "Você não está em nenhuma fila de espera."
            )
        );
    }

    // ======================================
    // FILAS ATIVAS
    // ======================================

    for (const fila of ativas) {

        const li = no("li", "list-group-item");

        li.append(

            no(

                "small",

                "text-muted d-block",

                `Código: ${fila.component_code}`
            ),

            no(

                "strong",

                "d-block",

                fila.component_name
            ),

            badgeStatus(fila.status),

            no(

                "small",

                "d-block mt-2 fw-bold",

                fila.posicao == null

                    ? "Posição indisponível"

                    : `Posição: ${fila.posicao}º`
            ),

            no(

                "small",

                "d-block",

                `Quantidade: ${fila.quantity} un. | Período: ${fila.duration_days} dia(s)`
            ),

            no(

                "small",

                "d-block text-muted",

                `Entrada: ${formatarData(fila.created_at)}`
            )
        );

        const btnCancelar = no(

            "button",

            "btn btn-outline-danger btn-sm mt-2 w-100",

            "Sair da fila"
        );

        btnCancelar.type = "button";

        btnCancelar.disabled =
            cancelamentosEmAndamento.has(fila.id);

        btnCancelar.addEventListener("click", () => {

            cancelarFila(fila);
        });

        li.append(btnCancelar);

        listaFilaEspera.append(li);
    }

    // ======================================
    // HISTÓRICO DA FILA
    // ======================================

    if (historico.length) {

        const li = no("li", "list-group-item");

        const detalhes = no("details", "small");

        detalhes.append(

            no(

                "summary",

                "fw-semibold",

                `Histórico da fila (${historico.length})`
            )
        );

        for (const fila of historico) {

            const registro = no(

                "div",

                "border-top pt-2 mt-2"
            );

            registro.append(

                no(

                    "strong",

                    "d-block",

                    fila.component_name
                ),

                badgeStatus(fila.status),

                no(

                    "small",

                    "d-block text-muted",

                    `Entrada: ${formatarDataCurta(fila.created_at)}`
                )
            );

            if (fila.reservation_id != null) {

                registro.append(

                    no(

                        "small",

                        "d-block",

                        `Reserva #${fila.reservation_id}`
                    )
                );
            }

            detalhes.append(registro);
        }

        li.append(detalhes);

        listaFilaEspera.append(li);
    }
}

// ==========================================
// 16. CANCELAR PARTICIPAÇÃO NA FILA
// ==========================================

async function cancelarFila(fila) {

    if (cancelamentosEmAndamento.has(fila.id)) {
        return;
    }

    const confirmar = window.confirm(

        `Deseja sair da fila de ${fila.component_name}? Você perderá sua posição.`
    );

    if (!confirmar) return;

    cancelamentosEmAndamento.add(fila.id);

    renderizarFila();

    try {

        const resposta = await apiRequest(

            `${ROTA_FILA}${encodeURIComponent(fila.id)}/cancelar`,

            {
                method: "PATCH"
            }
        );

        versaoAtualizacao++;

        filas = filas.map(item =>

            item.id === fila.id
                ? resposta
                : item
        );

        renderizarFila();

        renderizarEquipamentos();

        mostrarMensagem(

            "Participação na fila cancelada.",

            "success"
        );

        try {

            await atualizarDados();

        } catch (erro) {

            if (erro.status === 401) {

                tratarErro(erro);

            } else {

                mostrarMensagem(

                    "Fila cancelada, mas não foi possível atualizar os dados.",

                    "warning"
                );
            }
        }

    } catch (erro) {

        tratarErro(erro);

        if (erro.status === 409) {

            try {

                await atualizarDados();

            } catch (falha) {

                tratarErro(falha);
            }
        }

    } finally {

        cancelamentosEmAndamento.delete(fila.id);

        renderizarFila();
    }
}

// ==========================================
// 17. RENDERIZAR HISTÓRICO DE RESERVAS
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

                `Reserva #${reserva.id} | ${reserva.quantity} un.`
            )
        );

        const colRetirada = no(

            "td",

            "",

            formatarData(reserva.loan_date)
        );

        const devolucao = reserva.return_date

            ? formatarData(reserva.return_date)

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

        const colStatus = no("td", "pe-4 text-end");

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

    renderizarReservasAtivas(ordenadas);

    renderizarHistorico(ordenadas);
}

// ==========================================
// 18. IDENTIFICAR MODAL DE DETALHES
// ==========================================

function obterModalDetalhes() {

    const modais = Array.from(

        document.querySelectorAll('[id="modalDetalhes"]')
    );

    if (!modais.length) {

        console.error("Modal modalDetalhes não encontrado.");

        return null;
    }

    if (modais.length > 1) {

        console.warn(

            "Existem modais com o ID modalDetalhes duplicado."
        );
    }

    const modaisValidos = modais.filter(modal =>

        modal.querySelector("#detalhesNome") &&

        modal.querySelector("#detalhesCodigo") &&

        modal.querySelector("#detalhesDescricao") &&

        modal.querySelector("#detalhesEstoque") &&

        modal.querySelector("#btnDetalhesReservar") &&

        modal.querySelector(".modal-body")
    );

    return modaisValidos.find(modal =>

        modal.querySelector("#detalhesImagem") &&

        modal.querySelector("#detalhesSemImagem")

    ) || modaisValidos[0] || null;
}

const modalDetalhesEl = obterModalDetalhes();

// ==========================================
// 19. PREPARAR IMAGEM DO EQUIPAMENTO
// ==========================================

function prepararElementosImagem(modal) {

    const modalBody = modal.querySelector(".modal-body");

    let imagem = modal.querySelector("#detalhesImagem");

    let semImagem = modal.querySelector("#detalhesSemImagem");

    if (imagem && semImagem) {

        return {
            imagem,
            semImagem
        };
    }

    const container = no("div", "text-center mb-3");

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

    if (!semImagem) {

        semImagem = no(

            "div",

            "text-muted small border rounded py-4"
        );

        semImagem.id = "detalhesSemImagem";

        semImagem.textContent = "📷 Sem foto cadastrada";
    }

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

    container.append(imagem, semImagem);

    modalBody.prepend(container);

    return {
        imagem,
        semImagem
    };
}

// ==========================================
// 20. CARREGAR IMAGEM DO EQUIPAMENTO
// ==========================================

function carregarImagemEquipamento(item, modal) {

    const { imagem, semImagem } =
        prepararElementosImagem(modal);

    imagem.onload = null;

    imagem.onerror = null;

    imagem.removeAttribute("src");

    imagem.classList.add("d-none");

    semImagem.classList.remove("d-none");

    semImagem.textContent = "📷 Sem foto cadastrada";

    if (!item.image_url) {

        console.warn(

            "Equipamento sem image_url:",

            item.component_id
        );

        return;
    }

    try {

        const urlImagem = new URL(

            item.image_url,

            API_URL
        );

        if (

            urlImagem.origin !== new URL(API_URL).origin ||

            !["http:", "https:"].includes(urlImagem.protocol)

        ) {

            throw new Error("URL da imagem inválida.");
        }

        imagem.alt = `Fotografia de ${item.name}`;

        semImagem.textContent = "Carregando fotografia...";

        imagem.onload = () => {

            imagem.classList.remove("d-none");

            semImagem.classList.add("d-none");
        };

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

        console.error("Erro ao processar imagem:", erro);

        imagem.classList.add("d-none");

        semImagem.classList.remove("d-none");

        semImagem.textContent = "Fotografia indisponível.";
    }
}

// ==========================================
// 21. ABRIR MODAL DE DETALHES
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

    const nome = modalDetalhesEl.querySelector("#detalhesNome");

    const codigo = modalDetalhesEl.querySelector("#detalhesCodigo");

    const descricao = modalDetalhesEl.querySelector("#detalhesDescricao");

    const estoque = modalDetalhesEl.querySelector("#detalhesEstoque");

    const btnReservar = modalDetalhesEl.querySelector("#btnDetalhesReservar");

    nome.textContent = item.name || "Sem nome cadastrado";

    codigo.textContent = `Código: ${item.component_id ?? "—"}`;

    descricao.textContent = item.description || "Sem descrição cadastrada";

    estoque.textContent = formatarEstoque(item);

    try {

        carregarImagemEquipamento(item, modalDetalhesEl);

    } catch (erro) {

        console.error("Erro ao carregar fotografia:", erro);
    }

    // ======================================
    // CONFIGURAR AÇÕES DO MODAL
    // ======================================

    const acoes = acoesEquipamento(item);

    btnReservar.disabled = !acoes.reservar && !acoes.entrar;

    btnReservar.dataset.modo = acoes.reservar
        ? "reserva"
        : "fila";

    btnReservar.textContent = acoes.minhaFila

        ? "Você está na fila"

        : acoes.reservar

            ? "Avançar para Reserva"

            : acoes.entrar

                ? "Entrar na fila"

                : "Indisponível";

    btnReservar.classList.toggle(

        "btn-success",

        acoes.reservar
    );

    btnReservar.classList.toggle(

        "btn-warning",

        !acoes.reservar && acoes.entrar
    );

    btnReservar.classList.toggle(

        "btn-secondary",

        !acoes.reservar && !acoes.entrar
    );

    // Botão adicional para fila de espera

    let btnFila = modalDetalhesEl.querySelector("#btnDetalhesFila");

    if (!btnFila) {

        btnFila = no(

            "button",

            "btn btn-warning fw-bold",

            "Entrar na fila"
        );

        btnFila.id = "btnDetalhesFila";

        btnFila.type = "button";

        btnFila.addEventListener("click", () => {

            avancarDosDetalhes("fila");
        });

        btnReservar.after(btnFila);
    }

    btnFila.classList.toggle(

        "d-none",

        !(acoes.reservar && acoes.entrar)
    );

    bootstrap.Modal.getOrCreateInstance(

        modalDetalhesEl

    ).show();
}

// ==========================================
// 22. CRIAR CAMPOS DA FILA NO MODAL
// ==========================================

const campoDataDevolucao =
    document.getElementById("dataDevolucao");

const grupoDataDevolucao =

    campoDataDevolucao.closest(".mb-3") ||

    campoDataDevolucao.parentElement;

const grupoDuracao = no(

    "div",

    "mb-3 d-none"
);

const labelDuracao = no(

    "label",

    "form-label fw-semibold text-secondary small",

    "Período solicitado (dias)"
);

labelDuracao.htmlFor = "duracaoFila";

const duracaoFila = no("input", "form-control");

duracaoFila.id = "duracaoFila";

duracaoFila.type = "number";

duracaoFila.min = "1";

duracaoFila.max = "7";

duracaoFila.step = "1";

duracaoFila.defaultValue = "1";

duracaoFila.disabled = true;

grupoDuracao.append(

    labelDuracao,

    duracaoFila,

    no(

        "div",

        "form-text",

        "De 1 a 7 dias, contados a partir da conversão em reserva."
    )
);

grupoDataDevolucao.after(grupoDuracao);

const ajudaFila = no(

    "div",

    "alert alert-warning small d-none",

    "Sua solicitação respeitará a ordem de chegada. A reserva será criada quando houver estoque suficiente e dependerá de aprovação administrativa."
);

grupoDuracao.after(ajudaFila);

// ==========================================
// 23. PREENCHER MODAL DE SOLICITAÇÃO
// ==========================================

function preencherModalReserva(item, modo = "reserva") {

    equipamentoSelecionado = item;

    modoSolicitacao = modo;

    const naFila = modo === "fila";

    elementos.formReserva.reset();

    campoOutro.classList.add("d-none");

    campoOutro.required = false;

    // ======================================
    // CONFIGURAR DATAS
    // ======================================

    const agora = Date.now();

    const formatarManaus = ms =>

        new Date(ms - 4 * 3600000)
            .toISOString()
            .slice(0, 16);

    campoDataDevolucao.min = formatarManaus(agora);

    campoDataDevolucao.max = formatarManaus(

        agora + 7 * 86400000
    );

    // ======================================
    // ALTERNAR RESERVA E FILA
    // ======================================

    campoDataDevolucao.disabled = naFila;

    campoDataDevolucao.required = !naFila;

    grupoDataDevolucao.classList.toggle(

        "d-none",

        naFila
    );

    grupoDuracao.classList.toggle(

        "d-none",

        !naFila
    );

    duracaoFila.disabled = !naFila;

    duracaoFila.required = naFila;

    duracaoFila.value = "1";

    ajudaFila.classList.toggle(

        "d-none",

        !naFila
    );

    // ======================================
    // PREENCHER EQUIPAMENTO
    // ======================================

    document.getElementById(

        "reservaEquipamentoId"

    ).value = item.component_id;

    document.getElementById(

        "reservaEquipamentoNome"

    ).textContent = item.name;

    const qtd = document.getElementById("reservaQuantidade");

    qtd.value = "1";

    qtd.max = String(

        Math.max(

            0,

            Number(

                naFila

                    ? obterEstoqueTotal(item)

                    : item.quantity
            )
        )
    );

    document.getElementById(

        "textoEstoqueReserva"

    ).textContent = naFila

        ? `Estoque disponível/total: ${formatarEstoque(item)}. Informe a quantidade desejada.`

        : `Disponíveis: ${formatarEstoque(item)} unidade(s)`;

    // ======================================
    // ALTERAR TÍTULO E BOTÃO
    // ======================================

    const titulo =

        document.getElementById("modalReservaLabel") ||

        document.querySelector("#modalReserva .modal-title");

    if (titulo) {

        titulo.textContent = naFila

            ? "Entrar na fila de espera"

            : "Solicitar Equipamento";
    }

    elementos.btnEnviarReserva.textContent = naFila

        ? "Entrar na fila"

        : "Enviar Solicitação";

    elementos.btnEnviarReserva.classList.toggle(

        "btn-primary",

        !naFila
    );

    elementos.btnEnviarReserva.classList.toggle(

        "btn-warning",

        naFila
    );

    elementos.erroReserva.classList.add("d-none");

    elementos.erroReserva.textContent = "";
}

// ==========================================
// 24. ABRIR MODAL DE SOLICITAÇÃO
// ==========================================

function abrirReserva(item, modo = "reserva") {

    if (enviandoReserva) return;

    const acoes = acoesEquipamento(item);

    if (modo === "fila" ? !acoes.entrar : !acoes.reservar) {

        mostrarMensagem(

            acoes.minhaFila

                ? "Você já está na fila deste equipamento."

                : "Esta solicitação não está disponível no momento. Atualize os dados.",

            "warning"
        );

        return;
    }

    preencherModalReserva(item, modo);

    bootstrap.Modal.getOrCreateInstance(

        document.getElementById("modalReserva")

    ).show();
}

// ==========================================
// 25. ATUALIZAR DADOS DO BACKEND
// ==========================================

async function atualizarDados() {

    const versao = ++versaoAtualizacao;

    atualizandoDados++;

    try {

        const [

            componentes,

            minhasReservas,

            respostaFila

        ] = await Promise.all([

            apiRequest(ROTA_COMPONENTES),

            apiRequest(ROTA_RESERVAS),

            apiRequest(ROTA_FILA)

                .then(dados => ({ dados }))

                .catch(erro => ({ erro }))
        ]);

        if (respostaFila.erro?.status === 401) {

            throw respostaFila.erro;
        }

        if (

            !Array.isArray(componentes) ||

            !Array.isArray(minhasReservas)

        ) {

            throw new Error(

                "Formato inesperado na resposta de equipamentos ou reservas."
            );
        }

        if (versao !== versaoAtualizacao) return;

        equipamentos = componentes;

        reservas = minhasReservas;

        filaCarregada = Array.isArray(respostaFila.dados);

        filas = filaCarregada

            ? respostaFila.dados

            : [];

        erroFila = filaCarregada

            ? ""

            : "Fila indisponível. Verifique a rota /fila/ e tente atualizar.";

        if (respostaFila.erro) {

            console.warn(

                "Erro ao consultar fila:",

                respostaFila.erro.status,

                respostaFila.erro.message
            );
        }

        renderizarEquipamentos();

        renderizarReservas();

        renderizarFila();

    } finally {

        atualizandoDados--;
    }
}

// ==========================================
// 26. FILTRO DE BUSCA
// ==========================================

elementos.busca.addEventListener(

    "input",

    renderizarEquipamentos
);

// ==========================================
// 27. FILTROS DE EQUIPAMENTOS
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
// 28. ENCERRAR SESSÃO
// ==========================================

document.getElementById(

    "btnSair"

).addEventListener("click", () => {

    sessionStorage.removeItem("access_token");

    window.location.replace(LOGIN_URL);
});

// ==========================================
// 29. SOLICITAR PELO MODAL DE DETALHES
// ==========================================

function avancarDosDetalhes(modo) {

    if (

        !equipamentoSelecionado ||

        !modalDetalhesEl ||

        enviandoReserva

    ) return;

    const item = equipamentoSelecionado;

    const acoes = acoesEquipamento(item);

    if (modo === "fila" ? !acoes.entrar : !acoes.reservar) {

        return;
    }

    modalDetalhesEl.addEventListener(

        "hidden.bs.modal",

        () => abrirReserva(item, modo),

        { once: true }
    );

    bootstrap.Modal.getOrCreateInstance(

        modalDetalhesEl

    ).hide();
}

if (modalDetalhesEl) {

    const btnDetalhesReservar =

        modalDetalhesEl.querySelector("#btnDetalhesReservar");

    btnDetalhesReservar.addEventListener("click", () => {

        avancarDosDetalhes(

            btnDetalhesReservar.dataset.modo || "reserva"
        );
    });
}

// ==========================================
// 30. CAMPO DE JUSTIFICATIVA
// ==========================================

selectJustificativa.addEventListener("change", () => {

    const outro = selectJustificativa.value === "outro";

    campoOutro.classList.toggle(

        "d-none",

        !outro
    );

    campoOutro.required = outro;

    if (!outro) {

        campoOutro.value = "";
    }
});

// ==========================================
// 31. ENVIAR RESERVA OU FILA
// ==========================================

elementos.formReserva.addEventListener("submit", async evento => {

    evento.preventDefault();

    if (enviandoReserva) return;

    const item = equipamentoSelecionado;

    const naFila = modoSolicitacao === "fila";

    const erroFormulario = texto =>

        tratarErro(new Error(texto), "reserva");

    if (!item) {

        return erroFormulario(

            "Nenhum equipamento selecionado."
        );
    }

    // ======================================
    // VALIDAR QUANTIDADE
    // ======================================

    const quantidade = Number(

        document.getElementById("reservaQuantidade").value
    );

    const maximo = Number(

        naFila

            ? obterEstoqueTotal(item)

            : item.quantity
    );

    if (

        !Number.isInteger(quantidade) ||

        quantidade < 1 ||

        !Number.isFinite(maximo) ||

        quantidade > maximo

    ) {

        return erroFormulario(

            naFila

                ? "Informe uma quantidade válida dentro do estoque total."

                : "Informe uma quantidade válida dentro do estoque disponível."
        );
    }

    // ======================================
    // VALIDAR PRAZO
    // ======================================

    let dadosPrazo;

    if (naFila) {

        const dias = Number(duracaoFila.value);

        if (

            !Number.isInteger(dias) ||

            dias < 1 ||

            dias > 7

        ) {

            return erroFormulario(

                "Informe um período entre 1 e 7 dias."
            );
        }

        dadosPrazo = {

            duration_days: dias
        };

    } else {

        const valorData = campoDataDevolucao.value;

        const dataPrevista = new Date(`${valorData}-04:00`);

        const agora = Date.now();

        if (

            !valorData ||

            Number.isNaN(dataPrevista.getTime()) ||

            dataPrevista.getTime() <= agora

        ) {

            return erroFormulario(

                "Informe uma data futura válida para a devolução."
            );
        }

        if (dataPrevista.getTime() > agora + 7 * 86400000) {

            return erroFormulario(

                "O prazo máximo de empréstimo é de 7 dias."
            );
        }

        dadosPrazo = {

            expected_return_date: `${valorData}-04:00`
        };
    }

    // ======================================
    // VALIDAR JUSTIFICATIVA
    // ======================================

    const justificativa = selectJustificativa.value;

    const motivoOutro = campoOutro.value.trim();

    const observacoes = document.getElementById(

        "observacoes"

    ).value.trim();

    if (!justificativa) {

        return erroFormulario(

            "Selecione uma justificativa de uso."
        );
    }

    if (justificativa === "outro" && !motivoOutro) {

        return erroFormulario(

            "Especifique o motivo da solicitação."
        );
    }

    // ======================================
    // MONTAR OBSERVAÇÕES
    // ======================================

    const obsFinal = justificativa === "outro"

        ? [

            `Motivo: ${motivoOutro}`,

            observacoes

        ].filter(Boolean).join("\n")

        : observacoes;

    if (obsFinal.length > 255) {

        return erroFormulario(

            "O motivo e as observações juntos devem conter até 255 caracteres."
        );
    }

    // ======================================
    // MONTAR DADOS DA REQUISIÇÃO
    // ======================================

    // Reserva normal utiliza "Obs".
    // Fila de espera utiliza "obs".

    const dados = {

        component_id: String(item.component_id),

        quantity: quantidade,

        justificativa,

        ...dadosPrazo,

        ...(

            naFila

                ? { obs: obsFinal || null }

                : { Obs: obsFinal || null }
        )
    };

    // ======================================
    // BLOQUEAR ENVIOS SIMULTÂNEOS
    // ======================================

    enviandoReserva = true;

    elementos.btnEnviarReserva.disabled = true;

    elementos.btnEnviarReserva.textContent = "ENVIANDO...";

    elementos.erroReserva.classList.add("d-none");

    elementos.erroReserva.textContent = "";

    try {

        // ==================================
        // ENVIAR PARA O FASTAPI
        // ==================================

        const resposta = await apiRequest(

            naFila

                ? ROTA_FILA

                : ROTA_RESERVAS,

            {

                method: "POST",

                body: JSON.stringify(dados)
            }
        );

        versaoAtualizacao++;

        // ==================================
        // ATUALIZIZAR LISTAS LOCAIS
        // ==================================

        if (naFila) {

            filas = [

                resposta,

                ...filas.filter(

                    fila => fila.id !== resposta.id
                )
            ];

            renderizarFila();

            renderizarEquipamentos();

        } else {

            reservas = [

                resposta,

                ...reservas.filter(

                    reserva => reserva.id !== resposta.id
                )
            ];

            renderizarReservas();
        }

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

            naFila

                ? `Entrada na fila registrada!${
                    resposta.posicao != null

                        ? ` Posição: ${resposta.posicao}º.`

                        : ""
                } Acompanhe em Minha fila de espera.`

                : `Solicitação enviada! Reserva #${resposta.id}. Confira o status em Reservas Ativas.`,

            "success"
        );

        // ==================================
        // RECARREGAR DADOS DO BACKEND
        // ==================================

        try {

            await atualizarDados();

        } catch (erro) {

            if (erro.status === 401) {

                tratarErro(erro);

            } else {

                mostrarMensagem(

                    "Solicitação enviada, mas não foi possível atualizar as listas.",

                    "warning"
                );
            }
        }

    } catch (erro) {

        tratarErro(erro, "reserva");

        const texto = normalizar(erro.message);

        // Se o estoque mudar ou existir uma fila,
        // oferecer entrada na fila de espera.

        if (

            erro.status === 409 &&

            !naFila &&

            filaCarregada &&

            (

                texto.includes("fila de espera") ||

                texto.includes("estoque insuficiente") ||

                texto.includes("maior do que em estoque")
            )

        ) {

            const btnFila = no(

                "button",

                "btn btn-warning btn-sm d-block mt-2",

                "Entrar na fila de espera"
            );

            btnFila.type = "button";

            btnFila.addEventListener("click", () => {

                preencherModalReserva(item, "fila");

                document.getElementById(

                    "reservaQuantidade"

                ).value = String(quantidade);

                selectJustificativa.value = justificativa;

                selectJustificativa.dispatchEvent(

                    new Event("change")
                );

                campoOutro.value = motivoOutro;

                document.getElementById(

                    "observacoes"

                ).value = observacoes;

            }, { once: true });

            elementos.erroReserva.append(btnFila);
        }

    } finally {

        enviandoReserva = false;

        elementos.btnEnviarReserva.disabled = false;

        elementos.btnEnviarReserva.textContent =

            modoSolicitacao === "fila"

                ? "Entrar na fila"

                : "Enviar Solicitação";
    }
});

// ==========================================
// 32. INICIALIZAÇÃO DO PAINEL
// ==========================================

async function iniciar() {

    const token = sessionStorage.getItem("access_token");

    if (!token) {

        window.location.replace(LOGIN_URL);

        return;
    }

    try {

        // ==================================
        // CONSULTAR USUÁRIO AUTENTICADO
        // ==================================

        const usuario = await apiRequest(ROTA_USUARIO);

        if (!usuario?.is_active) {

            sessionStorage.removeItem("access_token");

            window.location.replace(LOGIN_URL);

            return;
        }

        // ==================================
        // IDENTIFICAR PERFIL
        // ==================================

        const perfis = {

            aluno_grad: "Aluno",

            aluno_pos: "Aluno",

            professor: "Professor",

            TAE: "TAE"
        };

        elementos.perfil.textContent =

            `${usuario.name} | Perfil: ${
                perfis[usuario.vinculo] || usuario.vinculo
            }`;

        // ==================================
        // CARREGAR EQUIPAMENTOS E FILAS
        // ==================================

        await atualizarDados();

        // ==================================
        // ATUALIZAÇÃO AUTOMÁTICA
        // ==================================

        window.setInterval(async () => {

            if (

                document.hidden ||

                atualizandoDados ||

                enviandoReserva ||

                cancelamentosEmAndamento.size ||

                document.querySelector(".modal.show")

            ) return;

            try {

                await atualizarDados();

            } catch (erro) {

                if (erro.status === 401) {

                    tratarErro(erro);

                } else {

                    console.warn(

                        "Não foi possível atualizar automaticamente o painel.",

                        erro.message
                    );
                }
            }

        }, INTERVALO_ATUALIZACAO);

    } catch (erro) {

        tratarErro(erro);
    }
}

// ==========================================
// 33. EXECUTAR PAINEL
// ==========================================

iniciar();