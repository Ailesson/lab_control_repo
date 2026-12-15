import { apiRequest } from "./api.js";

// ==========================================
// ELEMENTOS DA PÁGINA
// ==========================================

const el = id => document.getElementById(id);

const select = el("selectUsuarioQualificar");
const tabela = el("tabelaUsuariosEstagiarios");

const formPromover = el("formPromoverEstagiario");
const formNovo = el("formNovoUsuario");

const btnPromover = el("btnPromoverEstagiario");
const btnSalvar = el("btnSalvarNovoUsuario");
const btnAbrir = el("btnAbrirCadastro");

const modal = bootstrap.Modal.getOrCreateInstance(
    el("modalNovoUsuario")
);

// ==========================================
// ESTADO DA APLICAÇÃO
// ==========================================

let usuarios = [];
let autorizado = false;
let ocupado = false;
let listaCarregada = false;

// ==========================================
// FUNÇÕES AUXILIARES
// ==========================================

const digitos = valor =>
    String(valor ?? "").replace(/\D/g, "");

const normalizar = valor =>
    String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

const elegivel = u =>
    u.role === "user" &&
    u.is_active === true &&
    normalizar(u.status) !== "bloqueado";

// ==========================================
// LOGOUT
// ==========================================

function sair() {

    sessionStorage.removeItem("access_token");

    window.location.replace("./login_admin.html");
}

// ==========================================
// MENSAGENS E ALERTAS
// ==========================================

function mensagemGlobal(texto, tipo = "success") {

    const alerta = el("alertaGlobal");

    el("alertaGlobalTexto").textContent = texto;

    alerta.className =
        `alert alert-${tipo} alert-dismissible fade show shadow-sm`;
}

function mensagemModal(texto, tipo = "danger") {

    const alerta = el("mensagemNovoUsuario");

    alerta.textContent = texto;

    alerta.className =
        `alert alert-${tipo} mt-3 mb-0`;
}

function tratarErro(erro, mostrar = mensagemGlobal) {

    if (erro.status === 401) {

        sair();

        return;
    }

    mostrar(
        erro.message || "Não foi possível concluir a operação.",
        "danger"
    );
}

// ==========================================
// CONTROLE DOS BOTÕES
// ==========================================

function atualizarControles() {

    btnAbrir.disabled =
        !autorizado || ocupado;

    btnSalvar.disabled =
        !autorizado || ocupado;

    select.disabled =
        !autorizado ||
        ocupado ||
        !listaCarregada ||
        !usuarios.some(elegivel);

    btnPromover.disabled =
        select.disabled || !select.value;

    tabela.querySelectorAll("button[data-id]").forEach(botao => {

        const usuario = usuarios.find(
            u => String(u.id) === botao.dataset.id
        );

        botao.disabled =
            !autorizado ||
            ocupado ||
            !listaCarregada ||
            !usuario ||
            (
                botao.dataset.role === "control" &&
                !elegivel(usuario)
            );

    });
}

// ==========================================
// FUNÇÕES AUXILIARES DA TABELA
// ==========================================

function textoCelula(linha, valor) {

    const td = linha.insertCell();

    td.textContent = valor ?? "—";

    return td;
}

function estadoTabela(texto) {

    tabela.replaceChildren();

    const td = textoCelula(
        tabela.insertRow(),
        texto
    );

    td.colSpan = 4;

    td.className =
        "text-center text-muted py-4";
}

// ==========================================
// RENDERIZAR TABELA
// ==========================================

function renderizarTabela() {

    if (!listaCarregada) return;

    const filtro = el("filtroPerfil").value;

    const busca = normalizar(
        el("campoBuscaUsuario").value
    );

    // FILTRAR USUÁRIOS

    const exibidos = usuarios.filter(u => {

        const perfilOk =
            filtro === "todos" ||
            (
                filtro === "estagiario" &&
                u.role === "control"
            ) ||
            (
                filtro === "usuario" &&
                u.role === "user"
            );

        const dadosUsuario = normalizar(
            `${u.name} ${u.matricula ?? ""} ${u.email}`
        );

        return perfilOk && dadosUsuario.includes(busca);
    });

    tabela.replaceChildren();

    for (const u of exibidos) {

        const linha = tabela.insertRow();

        // NOME

        textoCelula(linha, u.name);

        // MATRÍCULA E E-MAIL

        const contato = textoCelula(
            linha,
            u.matricula ?? "—"
        );

        const email = document.createElement("small");

        email.className = "d-block text-muted";

        email.textContent = u.email;

        contato.append(email);

        // PERFIL DO USUÁRIO

        const status = linha.insertCell();

        const perfil = document.createElement("span");

        perfil.className = `badge ${
            u.role === "control"
                ? "bg-info text-dark"
                : "bg-secondary"
        }`;

        perfil.textContent =
            u.role === "control"
                ? "Estagiário"
                : "Usuário comum";

        status.append(perfil);

        // SITUAÇÃO DA CONTA

        const situacao = document.createElement("small");

        situacao.className =
            "d-block text-muted mt-1";

        situacao.textContent =
            u.is_active
                ? (u.status || "Ativo")
                : "Inativo";

        status.append(situacao);

        // BOTÃO DE AÇÃO

        const acoes = linha.insertCell();

        acoes.className = "text-end";

        const botao = document.createElement("button");

        botao.type = "button";

        botao.dataset.id = String(u.id);

        botao.dataset.role =
            u.role === "control"
                ? "user"
                : "control";

        botao.className = `btn btn-sm ${
            u.role === "control"
                ? "btn-outline-danger"
                : "btn-outline-info"
        }`;

        botao.textContent =
            u.role === "control"
                ? "Desqualificar"
                : "Qualificar";

        acoes.append(botao);
    }

    if (!exibidos.length) {

        estadoTabela("Nenhum registro encontrado.");
    }

    el("totalRegistros").textContent =
        `${exibidos.length} de ${usuarios.length} usuário(s)`;

    atualizarControles();
}

// ==========================================
// ATUALIZAR INDICADORES E SELECT
// ==========================================

function renderizarUsuarios() {

    // ESTAGIÁRIOS ATIVOS

    el("totalEstagiariosAtivos").textContent =
        usuarios.filter(u =>
            u.role === "control" &&
            u.is_active
        ).length;

    // USUÁRIOS ELEGÍVEIS

    el("totalUsuariosElegiveis").textContent =
        usuarios.filter(elegivel).length;

    // ESTAGIÁRIOS INATIVOS

    el("totalDesqualificados").textContent =
        usuarios.filter(u =>
            u.role === "control" &&
            !u.is_active
        ).length;

    // ATUALIZAR SELECT

    const anterior = select.value;

    const disponiveis = usuarios.filter(elegivel);

    select.replaceChildren(
        new Option(
            disponiveis.length
                ? "Selecione um usuário..."
                : "Nenhum usuário elegível",
            "",
            true,
            true
        )
    );

    select.options[0].disabled = true;

    for (const u of disponiveis) {

        select.add(
            new Option(
                `${u.name} — ${u.matricula ?? u.email}`,
                String(u.id)
            )
        );
    }

    if (
        disponiveis.some(
            u => String(u.id) === anterior
        )
    ) {

        select.value = anterior;
    }

    renderizarTabela();
}

// ==========================================
// CARREGAR USUÁRIOS DO BACKEND
// GET /user/
// ==========================================

async function carregarUsuarios() {

    try {

        const resposta = await apiRequest("/user/");

        if (!Array.isArray(resposta)) {

            throw new Error(
                "Resposta inválida ao listar usuários."
            );
        }

        // NÃO EXIBIR ADMINISTRADORES

        usuarios = resposta
            .filter(u =>
                ["user", "control"].includes(u.role)
            )
            .sort((a, b) =>
                String(a.name).localeCompare(
                    String(b.name),
                    "pt-BR"
                )
            );

        listaCarregada = true;

        renderizarUsuarios();

        return true;

    } catch (erro) {

        listaCarregada = false;

        estadoTabela(
            "Não foi possível carregar os usuários. Atualize a página."
        );

        atualizarControles();

        tratarErro(erro);

        return false;
    }
}

// ==========================================
// ALTERAR PERFIL DO USUÁRIO
// PATCH /user/{email}/role
// ==========================================

async function alterarPerfil(email, role) {

    if (!["user", "control"].includes(role)) {

        throw new Error("Perfil inválido.");
    }

    return apiRequest(
        `/user/${encodeURIComponent(email)}/role`,
        {
            method: "PATCH",

            body: JSON.stringify({
                role: role
            })
        }
    );
}

// ==========================================
// QUALIFICAR OU DESQUALIFICAR ESTAGIÁRIO
// ==========================================

async function decidirPerfil(id, role) {

    if (
        !autorizado ||
        ocupado ||
        !listaCarregada
    ) return;

    const usuario = usuarios.find(
        u => String(u.id) === String(id)
    );

    if (
        !usuario ||
        (
            role === "control" &&
            !elegivel(usuario)
        ) ||
        (
            role === "user" &&
            usuario.role !== "control"
        )
    ) return;

    const acao =
        role === "control"
            ? "qualificar"
            : "desqualificar";

    const confirmar = window.confirm(
        `Deseja ${acao} ${usuario.name}?`
    );

    if (!confirmar) return;

    ocupado = true;

    atualizarControles();

    try {

        await alterarPerfil(
            usuario.email,
            role
        );

        mensagemGlobal(
            role === "control"
                ? "Usuário qualificado como estagiário!"
                : "Estagiário retornou ao perfil de usuário comum!"
        );

        await carregarUsuarios();

    } catch (erro) {

        tratarErro(erro);

    } finally {

        ocupado = false;

        atualizarControles();
    }
}

// ==========================================
// VALIDAR CPF
// ==========================================

function cpfValido(valor) {

    const cpf = digitos(valor);

    if (
        cpf.length !== 11 ||
        /^(\d)\1{10}$/.test(cpf)
    ) {

        return false;
    }

    for (let pos = 9; pos <= 10; pos++) {

        let soma = 0;

        for (let i = 0; i < pos; i++) {

            soma +=
                Number(cpf[i]) * (pos + 1 - i);
        }

        const digito = (soma * 10) % 11;

        if (
            (digito === 10 ? 0 : digito) !==
            Number(cpf[pos])
        ) {

            return false;
        }
    }

    return true;
}

// ==========================================
// CADASTRAR NOVO USUÁRIO
// POST /user/
// ==========================================

formNovo.addEventListener("submit", async event => {

    event.preventDefault();

    if (
        !autorizado ||
        ocupado ||
        !formNovo.reportValidity()
    ) return;

    el("mensagemNovoUsuario")
        .classList.add("d-none");

    // COLETAR DADOS DO FORMULÁRIO

    const dados = {

        name: el("novoNome").value.trim(),

        cpf: digitos(
            el("novoCpf").value
        ),

        matricula: el("novaMatricula").value.trim(),

        telefone: digitos(
            el("novoTelefone").value
        ),

        email: el("novoEmail")
            .value
            .trim()
            .toLowerCase(),

        password: el("novaSenha").value

    };

    const promover =
        el("qualificarComoEstagiarioAoCriar").checked;

    // VALIDAR DADOS

    if (
        !dados.name ||
        !cpfValido(dados.cpf) ||
        !/^\d{8}$/.test(dados.matricula) ||
        ![10, 11].includes(dados.telefone.length)
    ) {

        mensagemModal(
            "Confira o nome, CPF, matrícula de 8 dígitos e telefone com DDD."
        );

        return;
    }

    // VALIDAR SENHAS

    if (
        dados.password.length < 8 ||
        dados.password !== el("confirmarNovaSenha").value
    ) {

        mensagemModal(
            "As senhas devem coincidir e conter pelo menos 8 caracteres."
        );

        return;
    }

    ocupado = true;

    atualizarControles();

    let criado = false;

    try {

        // CRIAR USUÁRIO COMUM

        const usuario = await apiRequest("/user/", {

            method: "POST",

            body: JSON.stringify(dados)
        });

        criado = true;

        // QUALIFICAR COMO ESTAGIÁRIO

        if (promover) {

            await alterarPerfil(
                usuario?.email || dados.email,
                "control"
            );
        }

        mensagemGlobal(
            promover
                ? "Usuário cadastrado e qualificado como estagiário!"
                : "Usuário cadastrado com sucesso!"
        );

        modal.hide();

        formNovo.reset();

        await carregarUsuarios();

    } catch (erro) {

        // USUÁRIO CRIADO, MAS QUALIFICAÇÃO NÃO CONFIRMADA

        if (criado) {

            modal.hide();

            formNovo.reset();

            if (erro.status === 401) {

                sair();

                return;
            }

            mensagemGlobal(
                `Usuário cadastrado, mas não foi possível confirmar a qualificação: ${erro.message}. Confira o perfil na lista antes de tentar novamente.`,
                "warning"
            );

            await carregarUsuarios();

        } else {

            tratarErro(
                erro,
                mensagemModal
            );
        }

    } finally {

        ocupado = false;

        atualizarControles();
    }
});

// ==========================================
// EVENTO DE QUALIFICAÇÃO PELO SELECT
// ==========================================

formPromover.addEventListener("submit", event => {

    event.preventDefault();

    decidirPerfil(
        select.value,
        "control"
    );
});

select.addEventListener(
    "change",
    atualizarControles
);

// ==========================================
// EVENTOS DA TABELA
// ==========================================

tabela.addEventListener("click", event => {

    const botao = event.target.closest(
        "button[data-id][data-role]"
    );

    if (botao) {

        decidirPerfil(
            botao.dataset.id,
            botao.dataset.role
        );
    }
});

// ==========================================
// FILTRO E BUSCA
// ==========================================

el("filtroPerfil").addEventListener(
    "change",
    renderizarTabela
);

el("campoBuscaUsuario").addEventListener(
    "input",
    renderizarTabela
);

// ==========================================
// BOTÃO DE SAIR
// ==========================================

el("btnSairAdmin").addEventListener(
    "click",
    sair
);

// ==========================================
// FECHAR ALERTA
// ==========================================

el("btnFecharAlerta").addEventListener("click", () => {

    el("alertaGlobal").classList.add("d-none");
});

// ==========================================
// LIMPAR MODAL AO FECHAR
// ==========================================

el("modalNovoUsuario").addEventListener(
    "hidden.bs.modal",
    () => {

        formNovo.reset();

        el("mensagemNovoUsuario")
            .classList.add("d-none");
    }
);

// ==========================================
// VERIFICAR AUTENTICAÇÃO DO ADMINISTRADOR
// ==========================================

async function iniciar() {

    if (!sessionStorage.getItem("access_token")) {

        sair();

        return;
    }

    try {

        const admin = await apiRequest("/user/me");

        if (
            admin?.role !== "admin" ||
            !admin.is_active
        ) {

            sair();

            return;
        }

        autorizado = true;

        el("nomeAdmin").textContent = admin.name;

        atualizarControles();

        await carregarUsuarios();

    } catch (erro) {

        if ([401, 403].includes(erro.status)) {

            sair();

        } else {

            tratarErro(erro);
        }
    }
}

// ==========================================
// INICIALIZAÇÃO
// ==========================================

iniciar();