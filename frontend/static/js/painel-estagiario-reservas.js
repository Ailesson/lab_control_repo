import { apiRequest } from "./api.js";

// ==========================================
// 1. CONFIGURAÇÕES
// ==========================================

const LOGIN_URL = "./login_estagiario.html";

const ROTA_PENDENTES = "/reservation/solicitacao";

const ROTA_FILA = "/fila/admin";

const ROTA_USUARIO = "/user/me";

const ROTA_DECISAO = (id, acao) =>
    `/reservation/status?reservation_id=${encodeURIComponent(id)}&status=${encodeURIComponent(acao)}`;

const INTERVALO_ATUALIZACAO = 30000;

// ==========================================
// 2. ELEMENTOS DO HTML
// ==========================================

const corpo = document.getElementById("corpoReservas");

const contador = document.getElementById("contadorReservas");

const mensagem = document.getElementById("mensagemReservas");

// ==========================================
// 3. VARIÁVEIS DE CONTROLE
// ==========================================

let reservas = [];

let filas = [];

let carregando = false;

let decidindo = false;

let filaCarregada = false;

let filtroFila = "aguardando";

// ==========================================
// 4. FUNÇÕES AUXILIARES
// ==========================================

function escapar(valor) {

    return String(valor ?? "").replace(
        /[&<>"']/g,

        caractere => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        })[caractere]
    );
}


function normalizar(valor) {

    return String(valor ?? "")
        .trim()
        .toLowerCase();
}


function formatarData(valor) {

    if (!valor) return "Não informada";

    let data;

    // Datas sem fuso horário armazenadas no SQLite
    // representam o horário de Manaus.

    if (
        typeof valor === "string" &&
        /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?$/.test(valor)
    ) {

        data = new Date(`${valor}-04:00`);

    } else {

        data = new Date(valor);
    }

    if (Number.isNaN(data.getTime())) {

        return "Data inválida";
    }

    return data.toLocaleString("pt-BR", {

        timeZone: "America/Manaus",

        day: "2-digit",

        month: "2-digit",

        year: "numeric",

        hour: "2-digit",

        minute: "2-digit"
    });
}


function mostrarMensagem(texto, erro = false) {

    mensagem.textContent = texto;

    mensagem.className = erro

        ? "text-danger"

        : "text-muted";
}


function tratarAutenticacao(erro) {

    if (erro.status === 401) {

        sessionStorage.removeItem("access_token");

        window.location.replace(LOGIN_URL);

        return true;
    }

    return false;
}

// ==========================================
// 5. VERIFICAR ESTAGIÁRIO
// ==========================================

async function verificarEstagiario() {

    const token = sessionStorage.getItem(
        "access_token"
    );

    if (!token) {

        window.location.replace(LOGIN_URL);

        return false;
    }

    const usuario = await apiRequest(
        ROTA_USUARIO
    );

    const role = normalizar(usuario?.role);
    const status = normalizar(usuario?.status);

    if (
        !usuario?.is_active ||
        role !== "control" ||
        status === "bloqueado" ||
        status === "inativo"
    ) {

        sessionStorage.removeItem("access_token");

        window.location.replace(LOGIN_URL);

        return false;
    }

    return true;
}

// ==========================================
// 6. STATUS DA FILA DE ESPERA
// ==========================================

function badgeFila(status) {

    const statusNormalizado = normalizar(status);

    const configuracoes = {

        aguardando: {

            classe: "bg-warning text-dark",

            texto: "Aguardando"
        },

        convertido: {

            classe: "bg-success",

            texto: "Convertido em reserva"
        },

        cancelado: {

            classe: "bg-danger",

            texto: "Cancelado"
        },

        expirado: {

            classe: "bg-secondary",

            texto: "Expirado"
        }
    };

    const configuracao = configuracoes[statusNormalizado] || {

        classe: "bg-secondary",

        texto: status || "Não informado"
    };

    return `
        <span class="badge ${configuracao.classe}">
            ${escapar(configuracao.texto)}
        </span>
    `;
}

// ==========================================
// 7. IDENTIFICAR RESERVA ORIGINADA DA FILA
// ==========================================

function buscarOrigemFila(reserva) {

    return filas.find(fila =>

        fila.reservation_id != null &&

        String(fila.reservation_id) ===
        String(reserva.id)
    );
}

// ==========================================
// 8. RENDERIZAR RESERVAS PENDENTES
// ==========================================

function renderizarReservas() {

    contador.textContent =

        `A aguardar análise (${reservas.length})`;

    if (!reservas.length) {

        corpo.innerHTML = `
            <tr>
                <td colspan="4"
                    class="text-center py-4 text-muted">

                    Nenhuma solicitação pendente.

                </td>
            </tr>
        `;

        return;
    }

    const ordenadas = [...reservas].sort((a, b) =>

        String(a.loan_date ?? "")
            .localeCompare(String(b.loan_date ?? ""))

        || Number(a.id) - Number(b.id)
    );

    corpo.innerHTML = ordenadas.map(reserva => {

        // ==================================
        // DADOS DO ALUNO
        // ==================================

        const aluno = reserva.user_name

            ?? reserva.user?.name

            ?? "Aluno não identificado";

        const matricula = reserva.user_matricula

            ?? reserva.user?.matricula

            ?? "Não informada";

        const vinculo = reserva.user_vinculo

            ?? reserva.user?.vinculo

            ?? "Vínculo não informado";

        // ==================================
        // DADOS DO EQUIPAMENTO
        // ==================================

        const equipamento = reserva.component_name

            ?? reserva.component?.name

            ?? "Equipamento não identificado";

        const patrimonio = reserva.component_code

            ?? reserva.component?.component_id

            ?? "Não informado";

        const quantidade = reserva.quantity ?? 0;

        const justificativa = reserva.justificativa

            ?? "Não informada";

        const observacoes = reserva.Obs

            ?? reserva.obs

            ?? "";

        // ==================================
        // DATAS
        // ==================================

        const dataSolicitacao = formatarData(
            reserva.loan_date
        );

        const dataDevolucao = formatarData(
            reserva.expected_return_date
        );

        // ==================================
        // ORIGEM DA RESERVA
        // ==================================

        const origemFila = buscarOrigemFila(
            reserva
        );

        let origemHTML;

        if (origemFila) {

            origemHTML = `
                <span class="badge bg-warning text-dark mt-2">
                    Fila de espera
                </span>

                <small class="d-block text-muted mt-1">

                    Entrada na fila:
                    ${escapar(formatarData(origemFila.created_at))}

                </small>

                <small class="d-block text-muted">

                    Solicitação #${escapar(origemFila.id)}

                </small>
            `;

        } else if (filaCarregada) {

            origemHTML = `
                <span class="badge bg-secondary mt-2">

                    Reserva direta

                </span>
            `;

        } else {

            origemHTML = `
                <small class="d-block text-muted mt-2">

                    Origem indisponível

                </small>
            `;
        }

        // ==================================
        // CONSTRUIR LINHA
        // ==================================

        return `
            <tr>

                <!-- ALUNO -->

                <td class="ps-4">

                    <strong>

                        ${escapar(aluno)}

                    </strong>

                    <br>

                    <small class="text-muted">

                        Matrícula: ${escapar(matricula)}

                        | ${escapar(vinculo)}

                    </small>

                    ${origemHTML}

                </td>

                <!-- EQUIPAMENTO -->

                <td>

                    <strong>

                        ${escapar(equipamento)}

                    </strong>

                    <br>

                    <small class="text-secondary">

                        Patrimônio: ${escapar(patrimonio)}

                    </small>

                    <small class="d-block fw-semibold mt-1">

                        Quantidade: ${escapar(quantidade)}

                    </small>

                    <small class="d-block text-muted mt-1">

                        Justificativa:
                        ${escapar(justificativa)}

                    </small>

                    ${
                        observacoes

                            ? `
                                <small class="d-block text-muted">

                                    Observações:
                                    ${escapar(observacoes)}

                                </small>
                            `

                            : ""
                    }

                </td>

                <!-- DATAS -->

                <td>

                    <span class="d-block small text-muted">

                        Solicitação:

                        <strong>
                            ${escapar(dataSolicitacao)}
                        </strong>

                    </span>

                    <span class="d-block small text-muted">

                        Devolução prevista:

                        <strong>
                            ${escapar(dataDevolucao)}
                        </strong>

                    </span>

                </td>

                <!-- AÇÕES -->

                <td class="text-center">

                    <div class="d-flex flex-wrap justify-content-center gap-2">

                        <button

                            type="button"

                            class="btn btn-sm btn-outline-danger fw-bold px-3"

                            data-id="${escapar(reserva.id)}"

                            data-acao="reject"

                            ${decidindo ? "disabled" : ""}>

                            Recusar

                        </button>

                        <button

                            type="button"

                            class="btn btn-sm btn-success fw-bold px-3"

                            data-id="${escapar(reserva.id)}"

                            data-acao="approve"

                            ${decidindo ? "disabled" : ""}>

                            Aprovar

                        </button>

                    </div>

                </td>

            </tr>
        `;

    }).join("");
}

// ==========================================
// 9. CRIAR TABELA DA FILA DE ESPERA
// ==========================================

function criarPainelFila() {

    if (document.getElementById("cardFilaEspera")) {

        return;
    }

    const tabela = corpo.closest("table");

    const cardReservas = tabela.closest(".card")

        || tabela.closest(".table-responsive")

        || tabela;

    const card = document.createElement("section");

    card.id = "cardFilaEspera";

    card.className = "card border-0 shadow-sm mt-4";

    card.innerHTML = `

        <!-- CABEÇALHO -->

        <div class="card-header bg-warning text-dark py-3">

            <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">

                <div>

                    <h5 class="fw-bold mb-1">

                        Fila de espera

                    </h5>

                    <small id="contadorFila">

                        Carregando solicitações...

                    </small>

                </div>

                <button

                    type="button"

                    id="btnAtualizarFila"

                    class="btn btn-sm btn-outline-dark fw-bold">

                    Atualizar

                </button>

            </div>

        </div>

        <!-- FILTROS -->

        <div class="card-body">

            <div class="row align-items-center g-2">

                <div class="col-md-6">

                    <label

                        for="filtroFila"

                        class="form-label fw-semibold small">

                        Filtrar por status

                    </label>

                    <select

                        id="filtroFila"

                        class="form-select form-select-sm">

                        <option value="aguardando" selected>

                            Aguardando disponibilidade

                        </option>

                        <option value="convertido">

                            Convertidos em reserva

                        </option>

                        <option value="cancelado">

                            Cancelados

                        </option>

                        <option value="expirado">

                            Expirados

                        </option>

                        <option value="todos">

                            Todos os registros

                        </option>

                    </select>

                </div>

            </div>

        </div>

        <!-- TABELA -->

        <div class="table-responsive">

            <table class="table table-hover align-middle mb-0">

                <thead>

                    <tr>

                        <th class="ps-4">Aluno</th>

                        <th>Equipamento</th>

                        <th>Quantidade / Período</th>

                        <th>Entrada na fila</th>

                        <th>Posição</th>

                        <th>Status</th>

                    </tr>

                </thead>

                <tbody id="corpoFila">

                    <tr>

                        <td colspan="6"
                            class="text-center text-muted py-4">

                            Carregando fila...

                        </td>

                    </tr>

                </tbody>

            </table>

        </div>

        <!-- RODAPÉ -->

        <div class="card-footer small">

            <span id="mensagemFila" class="text-muted">

                As reservas são geradas automaticamente
                conforme a disponibilidade do estoque.

            </span>

        </div>
    `;

    cardReservas.after(card);

    // ======================================
    // FILTRAR SOLICITAÇÕES
    // ======================================

    document.getElementById("filtroFila")
        .addEventListener("change", evento => {

            filtroFila = evento.target.value;

            renderizarFila();
        });

    // ======================================
    // ATUALIZAÇÃO MANUAL
    // ======================================

    document.getElementById("btnAtualizarFila")
        .addEventListener("click", async () => {

            await carregarDados();
        });
}

// ==========================================
// 10. RENDERIZAR FILA DE ESPERA
// ==========================================

function renderizarFila() {

    const corpoFila = document.getElementById(
        "corpoFila"
    );

    const contadorFila = document.getElementById(
        "contadorFila"
    );

    const mensagemFila = document.getElementById(
        "mensagemFila"
    );

    // ======================================
    // VERIFICAR DISPONIBILIDADE DA API
    // ======================================

    if (!filaCarregada) {

        contadorFila.textContent = "Fila indisponível";

        corpoFila.innerHTML = `
            <tr>

                <td colspan="6"
                    class="text-center py-4 text-danger">

                    Não foi possível consultar a fila de espera.

                </td>

            </tr>
        `;

        mensagemFila.textContent =

            "Verifique a disponibilidade da rota /fila/admin.";

        mensagemFila.className = "text-danger";

        return;
    }

    // ======================================
    // CONTABILIZAR STATUS
    // ======================================

    const aguardando = filas.filter(fila =>

        normalizar(fila.status) === "aguardando"
    ).length;

    const convertidos = filas.filter(fila =>

        normalizar(fila.status) === "convertido"
    ).length;

    const cancelados = filas.filter(fila =>

        normalizar(fila.status) === "cancelado"
    ).length;

    const expirados = filas.filter(fila =>

        normalizar(fila.status) === "expirado"
    ).length;

    contadorFila.textContent =

        `${aguardando} aguardando | ` +

        `${convertidos} convertidos | ` +

        `${cancelados} cancelados | ` +

        `${expirados} expirados`;

    // ======================================
    // FILTRAR REGISTROS
    // ======================================

    const registros = filas.filter(fila =>

        filtroFila === "todos" ||

        normalizar(fila.status) === filtroFila
    );

    // ======================================
    // ORDENAR POR EQUIPAMENTO E POSIÇÃO
    // ======================================

    registros.sort((a, b) => {

        const equipamentoA = String(
            a.component_name ?? ""
        );

        const equipamentoB = String(
            b.component_name ?? ""
        );

        const comparacao = equipamentoA.localeCompare(
            equipamentoB,
            "pt-BR"
        );

        if (comparacao !== 0) {

            return comparacao;
        }

        const posicaoA = a.posicao ?? Infinity;

        const posicaoB = b.posicao ?? Infinity;

        if (posicaoA !== posicaoB) {

            return posicaoA - posicaoB;
        }

        return String(a.created_at ?? "")
            .localeCompare(String(b.created_at ?? ""))

            || Number(a.id) - Number(b.id);
    });

    // ======================================
    // NENHUMA SOLICITAÇÃO
    // ======================================

    if (!registros.length) {

        corpoFila.innerHTML = `
            <tr>

                <td colspan="6"
                    class="text-center text-muted py-4">

                    Nenhuma solicitação encontrada.

                </td>

            </tr>
        `;

        mensagemFila.textContent =

            "Nenhum registro para o filtro selecionado.";

        mensagemFila.className = "text-muted";

        return;
    }

    // ======================================
    // MONTAR TABELA
    // ======================================

    corpoFila.innerHTML = registros.map(fila => {

        const ativa =

            normalizar(fila.status) === "aguardando";

        const posicao = ativa && fila.posicao != null

            ? `
                <span class="badge bg-warning text-dark fs-6">

                    ${escapar(fila.posicao)}º

                </span>
            `

            : "—";

        return `
            <tr>

                <!-- ALUNO -->

                <td class="ps-4">

                    <strong>

                        ${escapar(fila.user_name)}

                    </strong>

                    <small class="d-block text-muted">

                        Solicitação #${escapar(fila.id)}

                    </small>

                </td>

                <!-- EQUIPAMENTO -->

                <td>

                    <strong>

                        ${escapar(fila.component_name)}

                    </strong>

                    <small class="d-block text-muted">

                        Patrimônio:
                        ${escapar(fila.component_code)}

                    </small>

                    <small class="d-block text-muted mt-1">

                        Justificativa:
                        ${escapar(fila.justificativa)}

                    </small>

                    ${
                        fila.obs

                            ? `
                                <small class="d-block text-muted">

                                    Observações:
                                    ${escapar(fila.obs)}

                                </small>
                            `

                            : ""
                    }

                </td>

                <!-- QUANTIDADE E PERÍODO -->

                <td>

                    <strong>

                        ${escapar(fila.quantity)} unidade(s)

                    </strong>

                    <small class="d-block text-muted">

                        ${escapar(fila.duration_days)} dia(s)

                    </small>

                </td>

                <!-- DATA DE ENTRADA -->

                <td class="small">

                    ${escapar(formatarData(fila.created_at))}

                </td>

                <!-- POSIÇÃO -->

                <td>

                    ${posicao}

                </td>

                <!-- STATUS -->

                <td>

                    ${badgeFila(fila.status)}

                    ${
                        fila.reservation_id != null

                            ? `
                                <small class="d-block text-muted mt-1">

                                    Reserva #${escapar(fila.reservation_id)}

                                </small>
                            `

                            : ""
                    }

                    ${
                        fila.notified_at

                            ? `
                                <small class="d-block text-success mt-1">

                                    Notificado em:

                                    ${escapar(formatarData(fila.notified_at))}

                                </small>
                            `

                            : ""
                    }

                </td>

            </tr>
        `;

    }).join("");

    mensagemFila.textContent =

        `${registros.length} registro(s) exibido(s). ` +

        "O atendimento respeita a ordem de entrada por equipamento.";

    mensagemFila.className = "text-muted";
}

// ==========================================
// 11. CONSULTAR RESERVAS E FILAS
// ==========================================

async function carregarDados(mensagemSucesso = null) {

    if (carregando) return;

    carregando = true;

    const btnAtualizar = document.getElementById(
        "btnAtualizarFila"
    );

    if (btnAtualizar) {

        btnAtualizar.disabled = true;

        btnAtualizar.textContent = "Atualizando...";
    }

    try {

        // Consultar as duas rotas independentemente.
        // Uma falha na fila não impede a análise
        // das reservas normais.

        const [

            respostaReservas,

            respostaFila

        ] = await Promise.allSettled([

            apiRequest(ROTA_PENDENTES),

            apiRequest(ROTA_FILA)
        ]);

        // ==================================
        // VERIFICAR AUTENTICAÇÃO
        // ==================================

        for (const resposta of [

            respostaReservas,

            respostaFila

        ]) {

            if (

                resposta.status === "rejected" &&

                resposta.reason?.status === 401

            ) {

                throw resposta.reason;
            }
        }

        // ==================================
        // ATUALIZIZAR FILA
        // ==================================

        if (

            respostaFila.status === "fulfilled" &&

            Array.isArray(respostaFila.value)

        ) {

            filas = respostaFila.value;

            filaCarregada = true;

        } else {

            filas = [];

            filaCarregada = false;

            console.error(

                "Erro ao consultar fila:",

                respostaFila.reason
            );
        }

        // ==================================
        // ATUALIZAR RESERVAS
        // ==================================

        if (respostaReservas.status === "fulfilled") {

            const dados = respostaReservas.value;

            const lista = Array.isArray(dados)

                ? dados

                : dados?.items;

            if (!Array.isArray(lista)) {

                throw new Error(
                    "Formato de resposta inválido."
                );
            }

            reservas = lista;

            renderizarReservas();

            mostrarMensagem(

                mensagemSucesso ||

                `${reservas.length} solicitação(ões) aguardando análise.`
            );

        } else {

            reservas = [];

            contador.textContent = "Solicitações indisponíveis";

            corpo.innerHTML = `
                <tr>

                    <td colspan="4"
                        class="text-center text-danger py-4">

                        Não foi possível carregar as solicitações.

                    </td>

                </tr>
            `;

            mostrarMensagem(

                respostaReservas.reason?.message ||

                "Erro ao consultar reservas.",

                true
            );
        }

        // ==================================
        // RENDERIZAR FILA
        // ==================================

        renderizarFila();

    } catch (erro) {

        if (tratarAutenticacao(erro)) {

            return;
        }

        console.error("Erro ao carregar painel:", erro);

        reservas = [];

        contador.textContent = "Solicitações indisponíveis";

        corpo.innerHTML = `
            <tr>
                <td colspan="4"
                    class="text-center text-danger py-4">

                    Não foi possível atualizar as solicitações.

                </td>
            </tr>
        `;

        mostrarMensagem(

            erro.message ||

            "Não foi possível atualizar o painel.",

            true
        );

        renderizarFila();

    } finally {

        carregando = false;

        if (btnAtualizar) {

            btnAtualizar.disabled = false;

            btnAtualizar.textContent = "Atualizar";
        }
    }
}

// ==========================================
// 12. APROVAR OU RECUSAR RESERVA
// ==========================================

async function decidirReserva(id, acao) {

    if (decidindo || carregando) return;

    if (!["approve", "reject"].includes(acao)) {

        return;
    }

    // Verificar se a reserva está entre
    // as solicitações pendentes.

    const reserva = reservas.find(item =>

        String(item.id) === String(id)
    );

    if (!reserva) {

        mostrarMensagem(

            "Esta reserva não está mais pendente.",

            true
        );

        return;
    }

    const status = acao === "approve"

        ? "Aprovar"

        : "Recusar";

    const confirmar = window.confirm(

        status === "Aprovar"

            ? `Deseja aprovar a reserva #${id}?`

            : `Deseja recusar a reserva #${id}?`
    );

    if (!confirmar) return;

    decidindo = true;

    // Bloquear ações simultâneas.

    corpo.querySelectorAll("button[data-acao]")
        .forEach(botao => {

            botao.disabled = true;
        });

    try {

        await apiRequest(

            ROTA_DECISAO(id, status),

            {
                method: "PATCH"
            }
        );

        // Remover a solicitação decidida da lista local.

        reservas = reservas.filter(item =>

            String(item.id) !== String(id)
        );

        renderizarReservas();

        const texto = status === "Aprovar"

            ? "Reserva aprovada com sucesso!"

            : "Reserva recusada com sucesso!";

        mostrarMensagem(texto);

        await carregarDados(texto);

    } catch (erro) {

        if (tratarAutenticacao(erro)) {

            return;
        }

        console.error(

            "Erro ao atualizar reserva:",

            erro
        );

        if (erro.status === 409) {

            await carregarDados();
        }

        mostrarMensagem(

            erro.message ||

            "Erro ao atualizar reserva.",

            true
        );

    } finally {

        decidindo = false;

        renderizarReservas();
    }
}

// ==========================================
// 13. EVENTOS DOS BOTÕES
// ==========================================

corpo.addEventListener("click", async evento => {

    const botao = evento.target.closest(
        "button[data-acao]"
    );

    if (!botao || botao.disabled) {

        return;
    }

    await decidirReserva(

        botao.dataset.id,

        botao.dataset.acao
    );
});

// ==========================================
// 14. ENCERRAR SESSÃO
// ==========================================

document.getElementById("btnSair")
    .addEventListener("click", () => {

        sessionStorage.removeItem(
            "access_token"
        );

        window.location.replace(LOGIN_URL);
    });

// ==========================================
// 15. INICIALIZAÇÃO
// ==========================================

async function iniciar() {

    try {

        const autorizado = await verificarEstagiario();

        if (!autorizado) return;

        // Criar seção da fila dinamicamente.

        criarPainelFila();

        // Carregar reservas e filas.

        await carregarDados();

        // Atualizar automaticamente o painel.

        window.setInterval(async () => {

            if (

                document.hidden ||

                carregando ||

                decidindo

            ) {

                return;
            }

            await carregarDados();

        }, INTERVALO_ATUALIZACAO);

    } catch (erro) {

        console.error(

            "Erro ao inicializar painel:",

            erro
        );

        if (!tratarAutenticacao(erro)) {

            mostrarMensagem(

                erro.message ||

                "Não foi possível inicializar o painel.",

                true
            );
        }
    }
}

// ==========================================
// 16. EXECUTAR PAINEL
// ==========================================

iniciar();