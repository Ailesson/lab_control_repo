import { apiRequest } from "./api.js";

// ==========================================
// 1. CONFIGURAÇÕES
// ==========================================

const LOGIN_URL = "./login-estagiario.html";

const ROTA_USUARIO = "/user/me";

const ROTA_RESERVAS = "/reservation/control";

const FUSO_HORARIO = "America/Manaus";

const ROTA_ATENDIMENTO = (reservationId, novoStatus, obs) => {

    const parametros = new URLSearchParams({
        reservation_id: String(reservationId),
        novo_status: novoStatus,
        obs: obs
    });

    return `/reservation/devolver_emprestar?${parametros.toString()}`;
};

// ==========================================
// 2. ELEMENTOS DO HTML
// ==========================================

const elementos = {

    perfil: document.getElementById("perfilEstagiario"),

    mensagemPainel: document.getElementById("mensagemPainel"),

    tabela: document.getElementById("tabelaAtendimentos"),

    busca: document.getElementById("inputBusca"),

    btnBusca: document.getElementById("btnBusca"),

    btnSair: document.getElementById("btnSair"),

    infoAtualizacao: document.getElementById("infoAtualizacao"),

    kpiRetiradas: document.getElementById("kpiRetiradas"),

    kpiDevolucoes: document.getElementById("kpiDevolucoes"),

    kpiAtrasos: document.getElementById("kpiAtrasos"),

    modalKpi: document.getElementById("modalKpiDetalhes"),

    kpiTitulo: document.getElementById("kpiModalTitulo"),

    kpiSubtitulo: document.getElementById("kpiModalSubtitulo"),

    kpiTabela: document.getElementById("kpiModalTabelaCorpo"),

    modalAtendimento: document.getElementById("modalAtendimentoEstagiario"),

    form: document.getElementById("formAtendimentoEstagiario"),

    mensagemAtendimento: document.getElementById("mensagemAtendimento"),

    btnSalvar: document.getElementById("btnSalvarAtendimento"),

    foto: document.getElementById("fotoInspecao"),

    obs: document.getElementById("obsInspecao"),

    labelFoto: document.getElementById("labelFotoTitulo")

};

const modalAtendimento =
    bootstrap.Modal.getOrCreateInstance(
        elementos.modalAtendimento
    );

const modalKpi =
    bootstrap.Modal.getOrCreateInstance(
        elementos.modalKpi
    );

// ==========================================
// 3. VARIÁVEIS DE CONTROLE
// ==========================================

let reservas = [];

let reservaSelecionada = null;

let operacaoSelecionada = null;

let enviandoAtendimento = false;

let carregandoFila = false;

let filaValida = false;

let acessoAutorizado = false;

let arquivoSelecionado = null;

let urlPreview = null;

let dadosKpi = {
    retiradas: [],
    devolucoes: [],
    atrasos: []
};

// ==========================================
// 4. FUNÇÕES AUXILIARES
// ==========================================

function normalizar(valor) {

    return String(valor ?? "")
        .trim()
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "");
}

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

function mostrarMensagem(texto, tipo = "success") {

    elementos.mensagemPainel.textContent = texto;

    elementos.mensagemPainel.className =
        `alert alert-${tipo}`;
}

function limparMensagem() {

    elementos.mensagemPainel.textContent = "";

    elementos.mensagemPainel.className = "alert d-none";
}

function mostrarMensagemAtendimento(texto, tipo = "danger") {

    elementos.mensagemAtendimento.textContent = texto;

    elementos.mensagemAtendimento.className =
        `alert alert-${tipo}`;
}

function limparMensagemAtendimento() {

    elementos.mensagemAtendimento.textContent = "";

    elementos.mensagemAtendimento.className =
        "alert d-none";
}

function sair() {

    acessoAutorizado = false;

    sessionStorage.removeItem("access_token");

    window.location.replace("./login_estagiario.html");
}

function linhaVazia(texto, colunas = 4) {

    return `

        <tr>

            <td colspan="${colunas}"
                class="text-center text-muted py-4">

                ${escapar(texto)}

            </td>

        </tr>

    `;
}

// ==========================================
// 5. FORMATAÇÃO DE DATAS
// ==========================================

function converterData(valor) {

    if (!valor) {
        return null;
    }

    let texto = String(valor);

    // Considerar UTC quando o backend retornar
    // uma data sem informação de fuso horário.

    if (
        /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}/.test(texto) &&
        !/(Z|[+-]\d{2}:?\d{2})$/i.test(texto)
    ) {

        texto = texto.replace(" ", "T") + "Z";
    }

    const data = new Date(texto);

    if (Number.isNaN(data.getTime())) {
        return null;
    }

    return data;
}

function formatarData(valor) {

    const data = converterData(valor);

    if (!data) {
        return "Não informada";
    }

    return data.toLocaleString("pt-BR", {

        timeZone: FUSO_HORARIO,

        day: "2-digit",

        month: "2-digit",

        year: "numeric",

        hour: "2-digit",

        minute: "2-digit"

    });
}

function dataDoDia(valor) {

    const data = valor instanceof Date
        ? valor
        : converterData(valor);

    if (!data || Number.isNaN(data.getTime())) {
        return null;
    }

    return new Intl.DateTimeFormat("en-CA", {

        timeZone: FUSO_HORARIO,

        year: "numeric",

        month: "2-digit",

        day: "2-digit"

    }).format(data);
}

function dataEhHoje(valor) {

    const dia = dataDoDia(valor);

    return dia !== null &&
        dia === dataDoDia(new Date());
}

// ==========================================
// 6. CLASSIFICAÇÃO DAS RESERVAS
// ==========================================

// Reservas aprovadas aguardando retirada

function reservaConfirmada(reserva) {

    if (reserva.return_date) {
        return false;
    }

    return normalizar(reserva.status) === "confirmado";
}

// Reservas em posse do aluno

function reservaEmprestada(reserva) {

    if (reserva.return_date) {
        return false;
    }

    return [

        "emprestado",

        "atrasado"

    ].includes(normalizar(reserva.status));
}

// Reservas atrasadas

function reservaAtrasada(reserva) {

    if (!reservaEmprestada(reserva)) {
        return false;
    }

    if (normalizar(reserva.status) === "atrasado") {
        return true;
    }

    const prazo = converterData(
        reserva.expected_return_date
    );

    if (!prazo) {
        return false;
    }

    return prazo.getTime() < Date.now();
}

// Devoluções previstas para hoje e ainda não vencidas

function devolucaoEsperadaHoje(reserva) {

    return (

        reservaEmprestada(reserva) &&

        !reservaAtrasada(reserva) &&

        dataEhHoje(reserva.expected_return_date)

    );
}

// Somente reservas que permitem atendimento

function reservaAtendivel(reserva) {

    return reservaConfirmada(reserva) ||
        reservaEmprestada(reserva);
}

// ==========================================
// 7. IDENTIFICAR OPERAÇÃO
// ==========================================

function obterOperacao(reserva) {

    // RETIRADA PENDENTE

    if (reservaConfirmada(reserva)) {

        return {

            acao: "saida",

            novoStatus: "Emprestar",

            descricao: "Retirada Pendente",

            badge: "bg-primary",

            botao: "btn-primary",

            textoBotao: "Registrar Saída",

            icone: "bi-box-arrow-up-right"

        };
    }

    // DEVOLUÇÃO ATRASADA

    if (reservaAtrasada(reserva)) {

        return {

            acao: "retorno",

            novoStatus: "Devolver",

            descricao: "Atrasado",

            badge: "bg-danger",

            botao: "btn-warning text-dark",

            textoBotao: "Receber Atrasado",

            icone: "bi-exclamation-octagon"

        };
    }

    // DEVOLUÇÃO NORMAL

    if (reservaEmprestada(reserva)) {

        return {

            acao: "retorno",

            novoStatus: "Devolver",

            descricao: devolucaoEsperadaHoje(reserva)

                ? "Devolução Esperada Hoje"

                : "Equipamento Emprestado",

            badge: "bg-success",

            botao: "btn-success",

            textoBotao: "Registrar Devolução",

            icone: "bi-box-arrow-in-down-left"

        };
    }

    return null;
}

// ==========================================
// 8. DADOS DAS RESERVAS
// ==========================================

function nomeAluno(reserva) {

    return reserva.user_name ||
        "Aluno não informado";
}

function matriculaAluno(reserva) {

    return reserva.user_matricula ||
        "Não informada";
}

function nomeEquipamento(reserva) {

    return reserva.component_name ||
        `Equipamento #${reserva.component_id}`;
}

function codigoEquipamento(reserva) {

    return reserva.component_code ||
        "Não informado";
}

// ==========================================
// 9. ATUALIZAR INDICADORES
// ==========================================

function atualizarKpis() {

    dadosKpi.retiradas = reservas.filter(
        reservaConfirmada
    );

    dadosKpi.devolucoes = reservas.filter(
        devolucaoEsperadaHoje
    );

    dadosKpi.atrasos = reservas.filter(
        reservaAtrasada
    );

    elementos.kpiRetiradas.textContent =
        filaValida ? dadosKpi.retiradas.length : "—";

    elementos.kpiDevolucoes.textContent =
        filaValida ? dadosKpi.devolucoes.length : "—";

    elementos.kpiAtrasos.textContent =
        filaValida ? dadosKpi.atrasos.length : "—";
}

// ==========================================
// 10. ORDENAR FILA DE ATENDIMENTO
// ==========================================

function prioridadeReserva(reserva) {

    // Prioridade 1: atrasadas

    if (reservaAtrasada(reserva)) {
        return 0;
    }

    // Prioridade 2: aguardando retirada

    if (reservaConfirmada(reserva)) {
        return 1;
    }

    // Prioridade 3: devoluções de hoje

    if (devolucaoEsperadaHoje(reserva)) {
        return 2;
    }

    // Prioridade 4: demais empréstimos

    return 3;
}

function ordenarReservas(lista) {

    return [...lista].sort((a, b) => {

        const prioridadeA = prioridadeReserva(a);

        const prioridadeB = prioridadeReserva(b);

        if (prioridadeA !== prioridadeB) {

            return prioridadeA - prioridadeB;
        }

        const dataA =
            converterData(a.expected_return_date)?.getTime()
            ?? Infinity;

        const dataB =
            converterData(b.expected_return_date)?.getTime()
            ?? Infinity;

        return (dataA - dataB) ||
            (Number(a.id) - Number(b.id));
    });
}

// ==========================================
// 11. RENDERIZAR FILA DO BALCÃO
// ==========================================

function renderizarFila() {

    if (!filaValida) {

        elementos.tabela.innerHTML = linhaVazia(

            carregandoFila

                ? "Carregando atendimentos..."

                : "Fila indisponível. Clique em Buscar para atualizar."

        );

        return;
    }

    const termo = normalizar(
        elementos.busca.value
    );

    // Filtrar por nome, matrícula,
    // equipamento, código ou ID da reserva.

    const filtradas = reservas.filter(reserva => {

        const texto = normalizar(

            `${nomeAluno(reserva)} ` +

            `${matriculaAluno(reserva)} ` +

            `${nomeEquipamento(reserva)} ` +

            `${codigoEquipamento(reserva)} ` +

            `${reserva.id}`

        );

        return reservaAtendivel(reserva) &&
            texto.includes(termo);
    });

    const ordenadas = ordenarReservas(filtradas);

    elementos.tabela.replaceChildren();

    if (!ordenadas.length) {

        elementos.tabela.innerHTML = linhaVazia(
            "Nenhum atendimento encontrado."
        );

        return;
    }

    elementos.tabela.innerHTML = ordenadas.map(reserva => {

        const operacao = obterOperacao(reserva);

        if (!operacao) {
            return "";
        }

        return `

            <tr>

                <!-- ALUNO -->

                <td class="ps-4">

                    <strong class="text-dark">

                        ${escapar(nomeAluno(reserva))}

                    </strong><br>

                    <small class="text-muted">

                        Matrícula:
                        ${escapar(matriculaAluno(reserva))}

                    </small>

                </td>

                <!-- EQUIPAMENTO -->

                <td>

                    <strong>

                        ${escapar(nomeEquipamento(reserva))}

                    </strong><br>

                    <small class="text-secondary">

                        ${escapar(codigoEquipamento(reserva))}

                    </small><br>

                    <small class="text-muted">

                        Reserva #${escapar(reserva.id)} |
                        ${escapar(reserva.quantity)} un.

                    </small>

                </td>

                <!-- OPERAÇÃO -->

                <td>

                    <span class="badge ${operacao.badge}">

                        <i class="bi ${operacao.icone} me-1"></i>

                        ${operacao.descricao}

                    </span>

                    ${
                        reservaEmprestada(reserva)

                            ? `

                                <small class="d-block text-muted mt-1">

                                    Prazo:
                                    ${escapar(
                                        formatarData(
                                            reserva.expected_return_date
                                        )
                                    )}

                                </small>

                            `

                            : ""
                    }

                </td>

                <!-- AÇÃO -->

                <td class="text-end pe-4">

                    <button type="button"
                            class="btn btn-sm ${operacao.botao} fw-bold btn-atender"
                            data-reserva-id="${escapar(reserva.id)}"
                            ${
                                enviandoAtendimento || carregandoFila
                                    ? "disabled"
                                    : ""
                            }>

                        <i class="bi bi-camera me-1"></i>

                        ${operacao.textoBotao}

                    </button>

                </td>

            </tr>

        `;

    }).join("");
}

// ==========================================
// 12. CARREGAR RESERVAS DO BACKEND
// GET /reservation/control
// ==========================================

async function carregarFila() {

    if (!acessoAutorizado || carregandoFila) {
        return false;
    }

    carregandoFila = true;

    filaValida = false;

    elementos.btnBusca.disabled = true;

    elementos.infoAtualizacao.textContent =
        "Atualizando fila de atendimento...";

    renderizarFila();

    atualizarKpis();

    try {

        // CONSULTAR A NOVA ROTA DO ESTAGIÁRIO

        const resposta = await apiRequest(
            ROTA_RESERVAS
        );

        if (!Array.isArray(resposta)) {

            throw new Error(
                "Resposta inválida da API de reservas."
            );
        }

        // Somente reservas confirmadas,
        // emprestadas ou atrasadas.

        reservas = resposta.filter(
            reservaAtendivel
        );

        filaValida = true;

        elementos.infoAtualizacao.textContent =

            "Última atualização: " +

            new Date().toLocaleString("pt-BR", {
                timeZone: FUSO_HORARIO
            });

        return true;

    } catch (erro) {

        console.error(
            "Erro ao carregar fila:",
            erro
        );

        filaValida = false;

        reservas = [];

        elementos.infoAtualizacao.textContent =
            "Não foi possível atualizar a fila.";

        if (erro.status === 401) {

            sair();

            return false;
        }

        if (erro.status === 403) {

            mostrarMensagem(

                "Você não possui permissão para consultar as reservas.",

                "danger"
            );

            return false;
        }

        mostrarMensagem(

            erro.message ||
            "Não foi possível carregar os atendimentos.",

            "danger"
        );

        return false;

    } finally {

        carregandoFila = false;

        elementos.btnBusca.disabled =
            enviandoAtendimento || !acessoAutorizado;

        atualizarKpis();

        renderizarFila();
    }
}

// ==========================================
// 13. MODAL DOS INDICADORES
// ==========================================

elementos.modalKpi.addEventListener(

    "show.bs.modal",

    evento => {

        const card = evento.relatedTarget;

        const tipo = card?.dataset.tipo;

        if (!tipo) {

            evento.preventDefault();

            return;
        }

        const configuracoes = {

            retiradas: {

                titulo: "Retiradas Pendentes",

                subtitulo:
                    "Reservas confirmadas aguardando a retirada dos equipamentos."

            },

            devolucoes: {

                titulo: "Devoluções Esperadas Hoje",

                subtitulo:
                    "Equipamentos emprestados com devolução prevista para hoje e prazo ainda não vencido."

            },

            atrasos: {

                titulo: "Pendências em Atraso",

                subtitulo:
                    "Equipamentos emprestados com prazo de devolução vencido."

            }

        };

        const config = configuracoes[tipo];

        if (!config) {

            evento.preventDefault();

            return;
        }

        elementos.kpiTitulo.textContent =
            config.titulo;

        elementos.kpiSubtitulo.textContent =
            config.subtitulo;

        if (!filaValida) {

            elementos.kpiTabela.innerHTML = linhaVazia(

                "Dados indisponíveis. Atualize a fila.",

                3
            );

            return;
        }

        atualizarKpis();

        const lista = ordenarReservas(
            dadosKpi[tipo] || []
        );

        if (!lista.length) {

            elementos.kpiTabela.innerHTML = linhaVazia(

                "Nenhum registro encontrado nesta categoria.",

                3
            );

            return;
        }

        elementos.kpiTabela.innerHTML = lista.map(reserva => {

            const operacao = obterOperacao(reserva);

            let prazo = "Aguardando retirada";

            if (tipo === "devolucoes") {

                prazo = `Prazo: ${formatarData(
                    reserva.expected_return_date
                )}`;
            }

            if (tipo === "atrasos") {

                prazo = `Vencimento: ${formatarData(
                    reserva.expected_return_date
                )}`;
            }

            return `

                <tr>

                    <td class="ps-3">

                        <strong class="text-dark">

                            ${escapar(nomeAluno(reserva))}

                        </strong><br>

                        <small class="text-muted">

                            Matrícula:
                            ${escapar(matriculaAluno(reserva))}

                        </small>

                    </td>

                    <td>

                        <strong>

                            ${escapar(nomeEquipamento(reserva))}

                        </strong><br>

                        <small class="text-secondary">

                            Patrimônio:
                            ${escapar(codigoEquipamento(reserva))}

                        </small><br>

                        <small class="text-muted">

                            Reserva #${escapar(reserva.id)} |
                            ${escapar(reserva.quantity)} un.

                        </small>

                    </td>

                    <td class="text-end pe-3">

                        <span class="badge ${operacao.badge}">

                            ${operacao.descricao}

                        </span>

                        <small class="d-block text-muted mt-1">

                            ${escapar(prazo)}

                        </small>

                    </td>

                </tr>

            `;

        }).join("");
    }
);

// Permitir abertura dos indicadores pelo teclado

document.querySelectorAll(".card-kpi").forEach(card => {

    card.addEventListener("keydown", evento => {

        if (evento.key === "Enter" || evento.key === " ") {

            evento.preventDefault();

            modalKpi.show(card);
        }
    });
});

// ==========================================
// 14. UPLOAD E PREVIEW DA FOTOGRAFIA
// ==========================================

const fotoRoot = document.querySelector(
    "[data-foto-upload]"
);

const fotoBox = fotoRoot.querySelector(
    ".foto-box"
);

const fotoPreview = fotoRoot.querySelector(
    ".foto-preview"
);

const fotoPlaceholder = fotoRoot.querySelector(
    ".foto-placeholder"
);

const fotoRemover = fotoRoot.querySelector(
    ".foto-remover"
);

const fotoErro = fotoRoot.querySelector(
    ".foto-erro"
);

const formatosPermitidos = [

    "image/jpeg",

    "image/png",

    "image/webp"

];

const tamanhoMaximo =
    Number(fotoRoot.dataset.maxMb || 5)
    * 1024 * 1024;

// ==========================================
// LIMPAR FOTOGRAFIA
// ==========================================

function limparFoto() {

    arquivoSelecionado = null;

    elementos.foto.value = "";

    if (urlPreview) {

        URL.revokeObjectURL(urlPreview);
    }

    urlPreview = null;

    fotoPreview.removeAttribute("src");

    fotoPreview.classList.add("d-none");

    fotoPlaceholder.classList.remove("d-none");

    fotoRemover.classList.add("d-none");

    fotoErro.textContent = "";
}

// ==========================================
// VALIDAR FOTOGRAFIA
// ==========================================

function selecionarFoto(arquivo) {

    limparFoto();

    if (!arquivo) {
        return;
    }

    if (!formatosPermitidos.includes(arquivo.type)) {

        fotoErro.textContent =
            "Formato inválido. Utilize JPG, PNG ou WEBP.";

        return;
    }

    if (arquivo.size === 0) {

        fotoErro.textContent =
            "O arquivo está vazio.";

        return;
    }

    if (arquivo.size > tamanhoMaximo) {

        fotoErro.textContent =
            "A imagem deve possuir no máximo 5 MB.";

        return;
    }

    // Armazenar o arquivo em memória

    arquivoSelecionado = arquivo;

    // Gerar URL para pré-visualização

    urlPreview = URL.createObjectURL(arquivo);

    fotoPreview.src = urlPreview;

    fotoPreview.classList.remove("d-none");

    fotoPlaceholder.classList.add("d-none");

    fotoRemover.classList.remove("d-none");
}

// ==========================================
// SELECIONAR FOTO POR CLIQUE
// ==========================================

fotoBox.addEventListener("click", () => {

    if (!enviandoAtendimento) {

        elementos.foto.click();
    }
});

// Selecionar foto pelo teclado

fotoBox.addEventListener("keydown", evento => {

    if (evento.key === "Enter" || evento.key === " ") {

        evento.preventDefault();

        if (!enviandoAtendimento) {

            elementos.foto.click();
        }
    }
});

// Arquivo selecionado

elementos.foto.addEventListener("change", () => {

    if (enviandoAtendimento) {
        return;
    }

    const arquivo = elementos.foto.files[0];

    if (arquivo) {

        selecionarFoto(arquivo);
    }
});

// ==========================================
// ARRASTAR E SOLTAR IMAGEM
// ==========================================

[
    "dragenter",
    "dragover",
    "dragleave",
    "drop"

].forEach(evento => {

    fotoBox.addEventListener(evento, e => {

        e.preventDefault();

        e.stopPropagation();
    });
});

// Destaque durante o arraste

["dragenter", "dragover"].forEach(evento => {

    fotoBox.addEventListener(evento, () => {

        if (enviandoAtendimento) {
            return;
        }

        fotoBox.style.backgroundColor = "#e2e8f0";

        fotoBox.style.borderColor = "#0284c7";
    });
});

// Restaurar aparência

["dragleave", "drop"].forEach(evento => {

    fotoBox.addEventListener(evento, () => {

        fotoBox.style.backgroundColor = "#f8fafc";

        fotoBox.style.borderColor = "#cbd5e1";
    });
});

// Receber arquivo arrastado

fotoBox.addEventListener("drop", evento => {

    if (enviandoAtendimento) {
        return;
    }

    const arquivo = evento.dataTransfer.files[0];

    selecionarFoto(arquivo);
});

// Remover fotografia

fotoRemover.addEventListener("click", evento => {

    evento.stopPropagation();

    if (!enviandoAtendimento) {

        limparFoto();
    }
});

// ==========================================
// 15. ABRIR MODAL DE ATENDIMENTO
// ==========================================

function abrirAtendimento(reserva) {

    if (

        !acessoAutorizado ||

        enviandoAtendimento ||

        carregandoFila ||

        !filaValida

    ) {

        return;
    }

    const operacao = obterOperacao(reserva);

    if (!operacao) {

        mostrarMensagem(

            "Esta reserva não permite atendimento.",

            "warning"
        );

        return;
    }

    // Limpar formulário anterior

    elementos.form.reset();

    limparFoto();

    limparMensagemAtendimento();

    reservaSelecionada = reserva;

    operacaoSelecionada = operacao;

    // ======================================
    // IDENTIFICAÇÃO DA RESERVA
    // ======================================

    document.getElementById(
        "inputReservaId"
    ).value = reserva.id;

    document.getElementById(
        "inputAcao"
    ).value = operacao.novoStatus;

    // ======================================
    // ALUNO
    // ======================================

    document.getElementById(
        "inputAluno"
    ).value = nomeAluno(reserva);

    document.getElementById(
        "labelAluno"
    ).textContent = nomeAluno(reserva);

    // ======================================
    // EQUIPAMENTO
    // ======================================

    document.getElementById(
        "inputEquipamento"
    ).value = nomeEquipamento(reserva);

    document.getElementById(
        "labelEquipamento"
    ).textContent = nomeEquipamento(reserva);

    // ======================================
    // RESERVA E QUANTIDADE
    // ======================================

    document.getElementById(
        "labelReserva"
    ).textContent = `#${reserva.id}`;

    document.getElementById(
        "labelQuantidade"
    ).textContent = `${reserva.quantity} un.`;

    // ======================================
    // CONFIGURAR MODAL DE RETIRADA
    // ======================================

    if (operacao.acao === "saida") {

        document.getElementById(
            "modalTituloAtendimento"
        ).textContent = "Registro de Retirada";

        elementos.labelFoto.textContent =
            "Foto do Equipamento na Entrega (Saída)";

        elementos.btnSalvar.textContent =
            "Confirmar Saída do Material";

        elementos.btnSalvar.className =
            "btn btn-primary fw-bold";

    } else {

        // ==================================
        // CONFIGURAR MODAL DE DEVOLUÇÃO
        // ==================================

        document.getElementById(
            "modalTituloAtendimento"
        ).textContent = "Registro de Devolução";

        elementos.labelFoto.textContent =
            "Foto do Equipamento na Devolução (Retorno)";

        elementos.btnSalvar.textContent =
            "Confirmar Devolução do Material";

        elementos.btnSalvar.className =
            "btn btn-success fw-bold";
    }

    elementos.btnSalvar.disabled = false;

    modalAtendimento.show();
}

// ==========================================
// 16. EVENTOS DA TABELA DE ATENDIMENTOS
// ==========================================

elementos.tabela.addEventListener("click", evento => {

    const botao = evento.target.closest(
        ".btn-atender"
    );

    if (

        !botao ||

        !filaValida ||

        enviandoAtendimento ||

        carregandoFila

    ) {

        return;
    }

    const reservaId = botao.dataset.reservaId;

    const reserva = reservas.find(item =>

        String(item.id) === String(reservaId)

    );

    if (!reserva) {

        mostrarMensagem(

            "Reserva não encontrada na fila.",

            "danger"
        );

        return;
    }

    abrirAtendimento(reserva);
});

// ==========================================
// 17. CONTROLAR ENVIO DO FORMULÁRIO
// ==========================================

function controlarEnvio(enviando) {

    enviandoAtendimento = enviando;

    elementos.btnSalvar.disabled = enviando;

    elementos.obs.disabled = enviando;

    elementos.foto.disabled = enviando;

    fotoRemover.disabled = enviando;

    elementos.btnBusca.disabled =

        enviando ||

        carregandoFila ||

        !acessoAutorizado;

    elementos.btnSair.disabled = enviando;

    fotoBox.style.cursor =
        enviando ? "not-allowed" : "pointer";

    elementos.modalAtendimento

        .querySelectorAll('[data-bs-dismiss="modal"]')

        .forEach(botao => {

            botao.disabled = enviando;
        });

    if (enviando) {

        elementos.btnSalvar.innerHTML = `

            <span class="spinner-border spinner-border-sm me-2"
                  aria-hidden="true">
            </span>

            Registrando...

        `;

    } else {

        elementos.btnSalvar.textContent =

            operacaoSelecionada?.acao === "saida"

                ? "Confirmar Saída do Material"

                : "Confirmar Devolução do Material";
    }

    renderizarFila();
}

// Impedir fechamento do modal durante o envio

elementos.modalAtendimento.addEventListener(

    "hide.bs.modal",

    evento => {

        if (enviandoAtendimento) {

            evento.preventDefault();
        }
    }
);

// ==========================================
// 18. REGISTRAR RETIRADA OU DEVOLUÇÃO
// PATCH /reservation/devolver_emprestar
// ==========================================

elementos.form.addEventListener(

    "submit",

    async evento => {

        evento.preventDefault();

        // Impedir envios duplicados

        if (

            !acessoAutorizado ||

            enviandoAtendimento ||

            carregandoFila

        ) {

            return;
        }

        limparMensagemAtendimento();

        // ==================================
        // VALIDAR RESERVA
        // ==================================

        if (

            !reservaSelecionada ||

            !operacaoSelecionada ||

            !filaValida

        ) {

            mostrarMensagemAtendimento(

                "Nenhuma reserva válida selecionada. Atualize a fila."

            );

            return;
        }

        const reservaAtual = reservas.find(reserva =>

            String(reserva.id) ===
            String(reservaSelecionada.id)

        );

        const operacaoAtual = reservaAtual

            ? obterOperacao(reservaAtual)

            : null;

        // Verificar se a operação ainda é válida

        if (

            !operacaoAtual ||

            operacaoAtual.novoStatus !==
                operacaoSelecionada.novoStatus

        ) {

            mostrarMensagemAtendimento(

                "A situação desta reserva foi alterada. Feche e reabra o atendimento."

            );

            return;
        }

        // ==================================
        // VALIDAR FOTOGRAFIA
        // ==================================

        const foto = arquivoSelecionado;

        if (!foto) {

            mostrarMensagemAtendimento(

                "Selecione uma fotografia do equipamento.",

                "warning"
            );

            return;
        }

        if (

            foto.size === 0 ||

            foto.size > tamanhoMaximo ||

            !formatosPermitidos.includes(foto.type)

        ) {

            mostrarMensagemAtendimento(

                "Fotografia inválida.",

                "warning"
            );

            return;
        }

        // ==================================
        // VALIDAR OBSERVAÇÕES
        // ==================================

        const obs = elementos.obs.value.trim();

        if (!obs) {

            mostrarMensagemAtendimento(

                "Informe as observações sobre o estado do equipamento.",

                "warning"
            );

            return;
        }

        if (obs.length > 255) {

            mostrarMensagemAtendimento(

                "As observações devem possuir no máximo 255 caracteres.",

                "warning"
            );

            return;
        }

        // ==================================
        // IDENTIFICAR OPERAÇÃO
        // ==================================

        const reservationId = reservaSelecionada.id;

        const novoStatus =
            operacaoSelecionada.novoStatus;

        const isSaida =
            operacaoSelecionada.acao === "saida";

        // ==================================
        // MONTAR FORMDATA
        // ==================================

        const formData = new FormData();

        formData.append(

            "file",

            foto,

            foto.name
        );

        // ==================================
        // MONTAR ROTA
        // ==================================

        const rota = ROTA_ATENDIMENTO(

            reservationId,

            novoStatus,

            obs
        );

        controlarEnvio(true);

        let registrado = false;

        try {

            // ==================================
            // ENVIAR REQUISIÇÃO PARA O FASTAPI
            // ==================================

            await apiRequest(

                rota,

                {

                    method: "PATCH",

                    body: formData

                }
            );

            registrado = true;

            // Invalidar a lista anterior
            // antes de liberar outra operação.

            filaValida = false;

        } catch (erro) {

            console.error(

                "Erro ao registrar atendimento:",

                erro
            );

            if (erro.status === 401) {

                sair();

                return;
            }

            if (erro.status === 403) {

                mostrarMensagemAtendimento(

                    "Você não possui permissão para registrar este atendimento."

                );

            } else {

                mostrarMensagemAtendimento(

                    erro.message ||

                    "Não foi possível registrar o atendimento."

                );
            }

            // Atualizar a fila antes de permitir
            // uma nova tentativa.

            await carregarFila();

        } finally {

            controlarEnvio(false);
        }

        if (!registrado) {
            return;
        }

        // ==================================
        // OPERAÇÃO REALIZADA COM SUCESSO
        // ==================================

        renderizarFila();

        modalAtendimento.hide();

        // Atualizar reservas e indicadores

        const atualizou = await carregarFila();

        if (atualizou) {

            mostrarMensagem(

                isSaida

                    ? "Retirada registrada com sucesso!"

                    : "Devolução registrada com sucesso!",

                "success"
            );

        } else {

            mostrarMensagem(

                "Atendimento registrado, mas não foi possível atualizar a fila.",

                "warning"
            );
        }
    }
);

// ==========================================
// 19. LIMPAR MODAL AO FECHAR
// ==========================================

elementos.modalAtendimento.addEventListener(

    "hidden.bs.modal",

    () => {

        elementos.form.reset();

        limparFoto();

        limparMensagemAtendimento();

        reservaSelecionada = null;

        operacaoSelecionada = null;
    }
);

// ==========================================
// 20. PESQUISAR ALUNOS
// ==========================================

// Filtrar durante a digitação

elementos.busca.addEventListener(

    "input",

    () => {

        if (!acessoAutorizado) {
            return;
        }

        atualizarKpis();

        renderizarFila();
    }
);

// Atualizar e pesquisar ao clicar em Buscar

elementos.btnBusca.addEventListener(

    "click",

    async () => {

        if (

            !acessoAutorizado ||

            enviandoAtendimento ||

            carregandoFila

        ) {

            return;
        }

        limparMensagem();

        await carregarFila();
    }
);

// Pesquisar ao pressionar Enter

elementos.busca.addEventListener(

    "keydown",

    async evento => {

        if (evento.key !== "Enter") {
            return;
        }

        evento.preventDefault();

        if (

            !acessoAutorizado ||

            enviandoAtendimento ||

            carregandoFila

        ) {

            return;
        }

        limparMensagem();

        await carregarFila();
    }
);

// ==========================================
// 21. ENCERRAR SESSÃO
// ==========================================

// ==========================================
// 21. ENCERRAR SESSÃO
// ==========================================

document.getElementById("btnSair").addEventListener(
    "click",
    function (evento) {

        evento.preventDefault();

        sair();
    }
);

// ==========================================
// 22. VERIFICAR ESTAGIÁRIO AUTENTICADO
// ==========================================

async function iniciar() {

    elementos.btnBusca.disabled = true;

    const token = sessionStorage.getItem(
        "access_token"
    );

    if (!token) {

        sair();

        return;
    }

    try {

        // ==================================
        // CONSULTAR USUÁRIO AUTENTICADO
        // ==================================

        const usuario = await apiRequest(
            ROTA_USUARIO
        );

        const role = normalizar(
            usuario.role
        );

        const status = normalizar(
            usuario.status
        );

        // ==================================
        // VERIFICAR PERMISSÃO
        // ==================================

        if (

            !usuario.is_active ||

            role !== "control" ||

            status === "bloqueado" ||

            status === "inativo"

        ) {

            sair();

            return;
        }

        acessoAutorizado = true;

        elementos.perfil.textContent =
            usuario.name || "Estagiário";

        // ==================================
        // CARREGAR RESERVAS DO ESTAGIÁRIO
        // ==================================

        await carregarFila();

    } catch (erro) {

        console.error(

            "Erro ao iniciar painel do estagiário:",

            erro
        );

        acessoAutorizado = false;

        filaValida = false;

        if (

            erro.status === 401 ||

            erro.status === 403

        ) {

            sair();

            return;
        }

        mostrarMensagem(

            erro.message ||

            "Não foi possível iniciar o painel.",

            "danger"
        );

        elementos.infoAtualizacao.textContent =
            "Falha ao iniciar o painel. Recarregue a página.";

        atualizarKpis();

        renderizarFila();
    }
}

// ==========================================
// 23. EXECUTAR SISTEMA
// ==========================================

iniciar();