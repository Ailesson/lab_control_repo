import { apiRequest } from "./api.js";

// ==========================================
// 1. CONFIGURAÇÕES
// ==========================================

const LOGIN_URL = "./login_admin.html";

const ROTA_USUARIO_ATUAL = "/user/me";

const ROTA_USUARIOS = "/user/";

const ROTA_CADASTRO = "/user/";

const ROTA_ALTERAR_ROLE = email =>
    `/user/${encodeURIComponent(email)}/role`;

const ROLE_ADMIN = "admin";

const ROLE_ESTAGIARIO = "control";

const ROLE_USUARIO = "user";

// ==========================================
// 2. ELEMENTOS DO HTML
// ==========================================

const elementos = {

    nomeAdmin:
        document.getElementById("nomeAdmin"),

    btnSair:
        document.getElementById("btnSairAdmin"),

    alertaGlobal:
        document.getElementById("alertaGlobal"),

    alertaTexto:
        document.getElementById("alertaGlobalTexto"),

    btnFecharAlerta:
        document.getElementById("btnFecharAlerta"),

    totalEstagiarios:
        document.getElementById("totalEstagiariosAtivos"),

    totalElegiveis:
        document.getElementById("totalUsuariosElegiveis"),

    totalInativos:
        document.getElementById("totalDesqualificados"),

    totalRegistros:
        document.getElementById("totalRegistros"),

    formPromover:
        document.getElementById("formPromoverEstagiario"),

    selectUsuario:
        document.getElementById("selectUsuarioQualificar"),

    btnPromover:
        document.getElementById("btnPromoverEstagiario"),

    filtro:
        document.getElementById("filtroPerfil"),

    busca:
        document.getElementById("campoBuscaUsuario"),

    tabela:
        document.getElementById("tabelaUsuariosEstagiarios"),

    btnAbrirCadastro:
        document.getElementById("btnAbrirCadastro"),

    modalNovoUsuario:
        document.getElementById("modalNovoUsuario"),

    formNovoUsuario:
        document.getElementById("formNovoUsuario"),

    btnSalvarNovoUsuario:
        document.getElementById("btnSalvarNovoUsuario"),

    mensagemNovoUsuario:
        document.getElementById("mensagemNovoUsuario"),

    novoNome:
        document.getElementById("novoNome"),

    novoCpf:
        document.getElementById("novoCpf"),

    novaMatricula:
        document.getElementById("novaMatricula"),

    novoTelefone:
        document.getElementById("novoTelefone"),

    novoEmail:
        document.getElementById("novoEmail"),

    novaSenha:
        document.getElementById("novaSenha"),

    confirmarSenha:
        document.getElementById("confirmarNovaSenha"),

    qualificarAoCriar:
        document.getElementById(
            "qualificarComoEstagiarioAoCriar"
        )

};

// ==========================================
// 3. VARIÁVEIS DE CONTROLE
// ==========================================

let usuarios = [];

let administradorAutenticado = null;

let acessoAutorizado = false;

let listaValida = false;

let operacaoEmAndamento = false;

// ==========================================
// 4. ENCERRAR SESSÃO
// ==========================================

function sair() {

    acessoAutorizado = false;

    sessionStorage.removeItem("access_token");

    window.location.replace(LOGIN_URL);
}

// Registrar logout antes de inicializar os modais

elementos.btnSair.addEventListener(
    "click",
    evento => {

        evento.preventDefault();

        if (!operacaoEmAndamento) {

            sair();
        }
    }
);

const modalNovoUsuario =
    bootstrap.Modal.getOrCreateInstance(
        elementos.modalNovoUsuario
    );

// ==========================================
// 5. FUNÇÕES AUXILIARES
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

function apenasDigitos(valor) {

    return String(valor ?? "").replace(/\D/g, "");
}

function buscarUsuario(id) {

    return usuarios.find(usuario =>

        String(usuario.id) === String(id)

    );
}

// ==========================================
// 6. MENSAGENS DE FEEDBACK
// ==========================================

function mostrarAlerta(texto, tipo = "success") {

    elementos.alertaTexto.textContent = texto;

    elementos.alertaGlobal.className =

        `alert alert-${tipo} alert-dismissible fade show shadow-sm`;
}

function limparAlerta() {

    elementos.alertaTexto.textContent = "";

    elementos.alertaGlobal.classList.add("d-none");
}

function mostrarMensagemCadastro(texto, tipo = "danger") {

    elementos.mensagemNovoUsuario.textContent = texto;

    elementos.mensagemNovoUsuario.className =

        `alert alert-${tipo} mt-3 mb-0`;
}

function limparMensagemCadastro() {

    elementos.mensagemNovoUsuario.textContent = "";

    elementos.mensagemNovoUsuario.className =

        "alert d-none mt-3 mb-0";
}

elementos.btnFecharAlerta.addEventListener(
    "click",
    limparAlerta
);

// ==========================================
// 7. VERIFICAR STATUS DOS USUÁRIOS
// ==========================================

function usuarioAtivo(usuario) {

    return (

        usuario.is_active === true &&

        normalizar(usuario.status) === "liberado"

    );
}

function usuarioElegivel(usuario) {

    return (

        usuario.role === ROLE_USUARIO &&

        usuarioAtivo(usuario)

    );
}

function estagiarioAtivo(usuario) {

    return (

        usuario.role === ROLE_ESTAGIARIO &&

        usuarioAtivo(usuario)

    );
}

function estagiarioInativo(usuario) {

    return (

        usuario.role === ROLE_ESTAGIARIO &&

        !usuarioAtivo(usuario)

    );
}

// ==========================================
// 8. ATUALIZAR INDICADORES
// ==========================================

function atualizarIndicadores() {

    if (!listaValida) {

        elementos.totalEstagiarios.textContent = "—";

        elementos.totalElegiveis.textContent = "—";

        elementos.totalInativos.textContent = "—";

        return;
    }

    const ativos = usuarios.filter(
        estagiarioAtivo
    );

    const elegiveis = usuarios.filter(
        usuarioElegivel
    );

    const inativos = usuarios.filter(
        estagiarioInativo
    );

    elementos.totalEstagiarios.textContent =
        ativos.length;

    elementos.totalElegiveis.textContent =
        elegiveis.length;

    elementos.totalInativos.textContent =
        inativos.length;
}

// ==========================================
// 9. PREENCHER SELECT DE QUALIFICAÇÃO
// ==========================================

function preencherSelectUsuarios() {

    const valorAnterior =
        elementos.selectUsuario.value;

    elementos.selectUsuario.replaceChildren();

    const elegiveis = listaValida

        ? usuarios

            .filter(usuarioElegivel)

            .sort((a, b) =>
                a.name.localeCompare(b.name, "pt-BR")
            )

        : [];

    const opcaoInicial =
        document.createElement("option");

    opcaoInicial.value = "";

    opcaoInicial.disabled = true;

    opcaoInicial.selected = true;

    if (!listaValida) {

        opcaoInicial.textContent =
            "Usuários indisponíveis";

    } else {

        opcaoInicial.textContent = elegiveis.length

            ? "Selecione um usuário"

            : "Nenhum usuário elegível";
    }

    elementos.selectUsuario.appendChild(
        opcaoInicial
    );

    elegiveis.forEach(usuario => {

        const option =
            document.createElement("option");

        option.value = usuario.id;

        option.textContent =

            `${usuario.name} — ${usuario.matricula || "Sem matrícula"}`;

        elementos.selectUsuario.appendChild(
            option
        );
    });

    if (

        elegiveis.some(usuario =>

            String(usuario.id) === valorAnterior

        )

    ) {

        elementos.selectUsuario.value =
            valorAnterior;
    }

    elementos.selectUsuario.disabled =

        !acessoAutorizado ||

        !listaValida ||

        operacaoEmAndamento ||

        elegiveis.length === 0;

    elementos.btnPromover.disabled =

        elementos.selectUsuario.disabled ||

        !elementos.selectUsuario.value;
}

// ==========================================
// 10. BADGES DE PERFIL E STATUS
// ==========================================

function badgePerfil(usuario) {

    if (usuario.role === ROLE_ESTAGIARIO) {

        return `

            <span class="badge bg-info text-dark">

                <i class="bi bi-person-badge me-1"></i>

                Estagiário

            </span>

        `;
    }

    return `

        <span class="badge bg-secondary">

            <i class="bi bi-person me-1"></i>

            Usuário Comum

        </span>

    `;
}

function badgeStatus(usuario) {

    if (usuarioAtivo(usuario)) {

        return `

            <span class="badge bg-success">

                Acesso Liberado

            </span>

        `;
    }

    if (normalizar(usuario.status) === "bloqueado") {

        return `

            <span class="badge bg-danger">

                Bloqueado

            </span>

        `;
    }

    return `

        <span class="badge bg-secondary">

            Inativo / Não liberado

        </span>

    `;
}

// ==========================================
// 11. BOTÕES DA TABELA
// ==========================================

function criarBotaoAcao(usuario) {

    const desabilitado = operacaoEmAndamento

        ? "disabled"

        : "";

    // Desqualificar estagiário

    if (usuario.role === ROLE_ESTAGIARIO) {

        return `

            <button type="button"
                    class="btn btn-outline-danger btn-sm fw-bold btn-alterar-perfil"
                    data-usuario-id="${escapar(usuario.id)}"
                    data-role="user"
                    ${desabilitado}>

                <i class="bi bi-arrow-down-circle me-1"></i>

                Desqualificar

            </button>

        `;
    }

    // Qualificar usuário elegível

    if (usuarioElegivel(usuario)) {

        return `

            <button type="button"
                    class="btn btn-outline-info btn-sm fw-bold btn-alterar-perfil"
                    data-usuario-id="${escapar(usuario.id)}"
                    data-role="control"
                    ${desabilitado}>

                <i class="bi bi-arrow-up-circle me-1"></i>

                Qualificar

            </button>

        `;
    }

    return `

        <button type="button"
                class="btn btn-outline-secondary btn-sm"
                disabled>

            Não elegível

        </button>

    `;
}

// ==========================================
// 12. RENDERIZAR TABELA
// ==========================================

function renderizarTabela() {

    if (!listaValida) {

        elementos.tabela.innerHTML = `

            <tr>

                <td colspan="4"
                    class="text-center text-muted py-4">

                    Registros indisponíveis.

                </td>

            </tr>

        `;

        elementos.totalRegistros.textContent =
            "Dados indisponíveis";

        return;
    }

    const termo = normalizar(
        elementos.busca.value
    );

    const filtro = elementos.filtro.value;

    const filtrados = usuarios

        .filter(usuario => {

            // Filtrar perfil

            if (

                filtro === "estagiario" &&

                usuario.role !== ROLE_ESTAGIARIO

            ) {

                return false;
            }

            if (

                filtro === "usuario" &&

                usuario.role !== ROLE_USUARIO

            ) {

                return false;
            }

            // Filtrar nome, matrícula e e-mail

            const texto = normalizar(

                `${usuario.name} ` +

                `${usuario.matricula ?? ""} ` +

                `${usuario.email}`

            );

            return texto.includes(termo);

        })

        .sort((a, b) => {

            // Mostrar estagiários primeiro

            const prioridadeA =

                a.role === ROLE_ESTAGIARIO ? 0 : 1;

            const prioridadeB =

                b.role === ROLE_ESTAGIARIO ? 0 : 1;

            if (prioridadeA !== prioridadeB) {

                return prioridadeA - prioridadeB;
            }

            return a.name.localeCompare(
                b.name,
                "pt-BR"
            );

        });

    elementos.totalRegistros.textContent =

        `${filtrados.length} de ${usuarios.length} registros`;

    if (!filtrados.length) {

        elementos.tabela.innerHTML = `

            <tr>

                <td colspan="4"
                    class="text-center text-muted py-4">

                    Nenhum usuário encontrado.

                </td>

            </tr>

        `;

        return;
    }

    elementos.tabela.innerHTML = filtrados.map(usuario => `

        <tr>

            <!-- NOME -->

            <td>

                <div class="d-flex align-items-center gap-2">

                    <i class="bi bi-person-circle fs-4 text-secondary"></i>

                    <div>

                        <strong class="text-dark">

                            ${escapar(usuario.name)}

                        </strong>

                        <div class="small mt-1">

                            ${badgePerfil(usuario)}

                        </div>

                    </div>

                </div>

            </td>

            <!-- MATRÍCULA E EMAIL -->

            <td>

                <strong>

                    ${escapar(usuario.matricula || "Não informada")}

                </strong>

                <div class="small text-muted">

                    ${escapar(usuario.email)}

                </div>

            </td>

            <!-- STATUS -->

            <td>

                ${badgeStatus(usuario)}

            </td>

            <!-- AÇÕES -->

            <td class="text-end">

                ${criarBotaoAcao(usuario)}

            </td>

        </tr>

    `).join("");
}

// ==========================================
// 13. CONTROLAR BOTÕES E FORMULÁRIOS
// ==========================================

function controlarOperacao(emAndamento) {

    operacaoEmAndamento = emAndamento;

    elementos.btnSair.disabled =
        emAndamento;

    elementos.btnAbrirCadastro.disabled =

        emAndamento ||

        !acessoAutorizado ||

        !listaValida;

    elementos.btnSalvarNovoUsuario.disabled =

        emAndamento ||

        !acessoAutorizado ||

        !listaValida;

    elementos.formNovoUsuario

        .querySelectorAll("input")

        .forEach(campo => {

            campo.disabled = emAndamento;
        });

    elementos.modalNovoUsuario

        .querySelectorAll('[data-bs-dismiss="modal"]')

        .forEach(botao => {

            botao.disabled = emAndamento;
        });

    preencherSelectUsuarios();

    renderizarTabela();
}

// Impedir fechamento do modal durante uma operação

elementos.modalNovoUsuario.addEventListener(

    "hide.bs.modal",

    evento => {

        if (operacaoEmAndamento) {

            evento.preventDefault();
        }
    }
);

// ==========================================
// 14. CARREGAR USUÁRIOS
// GET /user/
// ==========================================

async function carregarUsuarios() {

    listaValida = false;

    try {

        const resposta = await apiRequest(
            ROTA_USUARIOS
        );

        if (!Array.isArray(resposta)) {

            throw new Error(
                "Resposta inválida da API."
            );
        }

        // Não exibir administradores nesta tela

        usuarios = resposta.filter(usuario =>

            [

                ROLE_USUARIO,

                ROLE_ESTAGIARIO

            ].includes(usuario.role)

        );

        listaValida = true;

        return true;

    } catch (erro) {

        usuarios = [];

        if (erro.status === 401) {

            sair();

            return false;
        }

        mostrarAlerta(

            erro.message ||

            "Não foi possível carregar os usuários.",

            "danger"
        );

        return false;

    } finally {

        atualizarIndicadores();

        preencherSelectUsuarios();

        renderizarTabela();
    }
}

// ==========================================
// 15. ALTERAR PERFIL NO BACKEND
// PATCH /user/{email}/role
// ==========================================

async function atualizarPerfilBackend(email, novoRole) {

    return await apiRequest(

        ROTA_ALTERAR_ROLE(email),

        {

            method: "PATCH",

            body: JSON.stringify({

                role: novoRole

            })

        }
    );
}

// ==========================================
// 16. QUALIFICAR / DESQUALIFICAR USUÁRIO
// ==========================================

async function alterarPerfil(usuarioId, novoRole) {

    if (

        !acessoAutorizado ||

        !listaValida ||

        operacaoEmAndamento

    ) {

        return;
    }

    limparAlerta();

    const usuario = buscarUsuario(usuarioId);

    if (!usuario) {

        mostrarAlerta(

            "Usuário não encontrado.",

            "danger"
        );

        return;
    }

    // Não permitir alterar administradores

    if (

        usuario.role === ROLE_ADMIN ||

        String(usuario.id) ===

        String(administradorAutenticado.id)

    ) {

        mostrarAlerta(

            "Não é permitido alterar esse perfil.",

            "danger"
        );

        return;
    }

    // Validar perfil de destino

    if (![

        ROLE_ESTAGIARIO,

        ROLE_USUARIO

    ].includes(novoRole)) {

        mostrarAlerta(

            "Perfil solicitado inválido.",

            "danger"
        );

        return;
    }

    if (usuario.role === novoRole) {

        return;
    }

    // Somente usuários ativos podem ser qualificados

    if (

        novoRole === ROLE_ESTAGIARIO &&

        !usuarioElegivel(usuario)

    ) {

        mostrarAlerta(

            "Somente usuários com acesso liberado podem ser qualificados.",

            "warning"
        );

        return;
    }

    if (

        novoRole === ROLE_USUARIO &&

        usuario.role !== ROLE_ESTAGIARIO

    ) {

        return;
    }

    // Confirmar operação

    const mensagem =

        novoRole === ROLE_ESTAGIARIO

            ? `Deseja qualificar ${usuario.name} como estagiário?`

            : `Deseja remover as permissões de estagiário de ${usuario.name}?`;

    if (!window.confirm(mensagem)) {

        return;
    }

    controlarOperacao(true);

    let atualizado = false;

    try {

        await atualizarPerfilBackend(

            usuario.email,

            novoRole

        );

        atualizado = true;

    } catch (erro) {

        if (erro.status === 401) {

            sair();

            return;
        }

        mostrarAlerta(

            erro.message ||

            "Não foi possível alterar o perfil.",

            "danger"
        );

    } finally {

        if (acessoAutorizado) {

            const recarregou =
                await carregarUsuarios();

            controlarOperacao(false);

            if (atualizado && acessoAutorizado) {

                if (!recarregou) {

                    mostrarAlerta(

                        "Perfil alterado, mas não foi possível atualizar a lista.",

                        "warning"
                    );

                } else {

                    mostrarAlerta(

                        novoRole === ROLE_ESTAGIARIO

                            ? `${usuario.name} foi qualificado como estagiário.`

                            : `${usuario.name} retornou ao perfil de usuário comum.`,

                        "success"
                    );
                }
            }
        }
    }
}

// ==========================================
// 17. FORMULÁRIO DE QUALIFICAÇÃO
// ==========================================

elementos.formPromover.addEventListener(

    "submit",

    async evento => {

        evento.preventDefault();

        const usuarioId =
            elementos.selectUsuario.value;

        if (!usuarioId) {

            mostrarAlerta(

                "Selecione um usuário para qualificar.",

                "warning"
            );

            return;
        }

        await alterarPerfil(

            usuarioId,

            ROLE_ESTAGIARIO

        );
    }
);

elementos.selectUsuario.addEventListener(

    "change",

    () => {

        elementos.btnPromover.disabled =

            !acessoAutorizado ||

            !listaValida ||

            operacaoEmAndamento ||

            !elementos.selectUsuario.value;
    }
);

// ==========================================
// 18. EVENTOS DOS BOTÕES DA TABELA
// ==========================================

elementos.tabela.addEventListener(

    "click",

    async evento => {

        const botao = evento.target.closest(

            ".btn-alterar-perfil"

        );

        if (

            !botao ||

            botao.disabled ||

            operacaoEmAndamento

        ) {

            return;
        }

        await alterarPerfil(

            botao.dataset.usuarioId,

            botao.dataset.role

        );
    }
);

// ==========================================
// 19. VALIDAÇÃO DO CPF
// ==========================================

function cpfValido(valor) {

    const cpf = apenasDigitos(valor);

    if (

        cpf.length !== 11 ||

        /^(\d)\1{10}$/.test(cpf)

    ) {

        return false;
    }

    for (let posicao = 9; posicao <= 10; posicao++) {

        let soma = 0;

        for (let i = 0; i < posicao; i++) {

            soma +=

                Number(cpf[i]) *

                (posicao + 1 - i);
        }

        let digito = (soma * 10) % 11;

        if (digito === 10) {

            digito = 0;
        }

        if (digito !== Number(cpf[posicao])) {

            return false;
        }
    }

    return true;
}

// ==========================================
// 20. MÁSCARAS DOS CAMPOS
// ==========================================

// CPF

elementos.novoCpf.addEventListener(

    "input",

    () => {

        let valor = apenasDigitos(

            elementos.novoCpf.value

        ).slice(0, 11);

        valor = valor.replace(

            /(\d{3})(\d)/,

            "$1.$2"

        );

        valor = valor.replace(

            /(\d{3})(\d)/,

            "$1.$2"

        );

        valor = valor.replace(

            /(\d{3})(\d{1,2})$/,

            "$1-$2"

        );

        elementos.novoCpf.value = valor;
    }
);

// Matrícula

elementos.novaMatricula.addEventListener(

    "input",

    () => {

        elementos.novaMatricula.value =

            apenasDigitos(

                elementos.novaMatricula.value

            ).slice(0, 8);
    }
);

// Telefone

elementos.novoTelefone.addEventListener(

    "input",

    () => {

        let valor = apenasDigitos(

            elementos.novoTelefone.value

        ).slice(0, 11);

        if (valor.length > 10) {

            valor = valor.replace(

                /^(\d{2})(\d{5})(\d{4})$/,

                "($1) $2-$3"

            );

        } else if (valor.length === 10) {

            valor = valor.replace(

                /^(\d{2})(\d{4})(\d{4})$/,

                "($1) $2-$3"

            );

        } else if (valor.length > 2) {

            valor = valor.replace(

                /^(\d{2})(\d+)/,

                "($1) $2"

            );
        }

        elementos.novoTelefone.value = valor;
    }
);

// ==========================================
// 21. VALIDAR NOVO CADASTRO
// ==========================================

function obterDadosCadastro() {

    const name =
        elementos.novoNome.value.trim();

    const cpf = apenasDigitos(
        elementos.novoCpf.value
    );

    const matricula = apenasDigitos(
        elementos.novaMatricula.value
    );

    const telefone = apenasDigitos(
        elementos.novoTelefone.value
    );

    const email =
        elementos.novoEmail.value.trim().toLowerCase();

    const password =
        elementos.novaSenha.value;

    const confirmarSenha =
        elementos.confirmarSenha.value;

    if (!name || name.length > 150) {

        throw new Error(

            "Informe um nome válido."

        );
    }

    if (!cpfValido(cpf)) {

        throw new Error(

            "O CPF informado é inválido."

        );
    }

    if (matricula.length !== 8) {

        throw new Error(

            "A matrícula deve possuir 8 dígitos."

        );
    }

    if (![10, 11].includes(telefone.length)) {

        throw new Error(

            "Informe um telefone válido com DDD."

        );
    }

    if (!email || !elementos.novoEmail.checkValidity()) {

        throw new Error(

            "Informe um e-mail válido."

        );
    }

    if (password.length < 8) {

        throw new Error(

            "A senha deve possuir pelo menos 8 caracteres."

        );
    }

    if (password !== confirmarSenha) {

        throw new Error(

            "As senhas não coincidem."

        );
    }

    // Verificar possíveis duplicidades na lista carregada

    const emailExistente = usuarios.some(usuario =>

        normalizar(usuario.email) === normalizar(email)

    );

    if (emailExistente) {

        throw new Error(

            "Este e-mail já está cadastrado."

        );
    }

    const cpfExistente = usuarios.some(usuario =>

        apenasDigitos(usuario.cpf) === cpf

    );

    if (cpfExistente) {

        throw new Error(

            "Este CPF já está cadastrado."

        );
    }

    const matriculaExistente = usuarios.some(usuario =>

        String(usuario.matricula) === matricula

    );

    if (matriculaExistente) {

        throw new Error(

            "Esta matrícula já está cadastrada."

        );
    }

    // Campos correspondentes ao UserCreate do FastAPI

    return {

        name,

        email,

        password,

        cpf,

        matricula,

        telefone

    };
}

// ==========================================
// 22. CADASTRAR NOVO USUÁRIO
// POST /user/
// ==========================================

elementos.formNovoUsuario.addEventListener(

    "submit",

    async evento => {

        evento.preventDefault();

        if (

            !acessoAutorizado ||

            !listaValida ||

            operacaoEmAndamento

        ) {

            return;
        }

        limparMensagemCadastro();

        limparAlerta();

        if (!elementos.formNovoUsuario.reportValidity()) {

            return;
        }

        let dados;

        try {

            dados = obterDadosCadastro();

        } catch (erro) {

            mostrarMensagemCadastro(

                erro.message,

                "warning"
            );

            return;
        }

        const qualificarComoEstagiario =

            elementos.qualificarAoCriar.checked;

        controlarOperacao(true);

        elementos.btnSalvarNovoUsuario.innerHTML = `

            <span class="spinner-border spinner-border-sm me-1"
                  aria-hidden="true">
            </span>

            Salvando...

        `;

        let usuarioCriado = false;

        let perfilAlterado = false;

        try {

            // ETAPA 1:
            // Criar usuário comum

            const novoUsuario = await apiRequest(

                ROTA_CADASTRO,

                {

                    method: "POST",

                    body: JSON.stringify(dados)

                }

            );

            usuarioCriado = true;

            // ETAPA 2:
            // Qualificar como estagiário, se solicitado

            if (qualificarComoEstagiario) {

                await atualizarPerfilBackend(

                    novoUsuario?.email || dados.email,

                    ROLE_ESTAGIARIO

                );

                perfilAlterado = true;
            }

        } catch (erro) {

            if (erro.status === 401) {

                sair();

                return;
            }

            // Se o cadastro não foi concluído,
            // manter o modal aberto.

            if (!usuarioCriado) {

                mostrarMensagemCadastro(

                    erro.message ||

                    "Não foi possível cadastrar o usuário."

                );
            }

        } finally {

            elementos.btnSalvarNovoUsuario.textContent =

                "Salvar Usuário";

            if (acessoAutorizado) {

                controlarOperacao(false);
            }
        }

        if (!usuarioCriado || !acessoAutorizado) {

            return;
        }

        // O cadastro foi concluído.
        // Fechar o formulário mesmo se a promoção falhar,
        // evitando cadastrar o mesmo usuário novamente.

        elementos.formNovoUsuario.reset();

        modalNovoUsuario.hide();

        controlarOperacao(true);

        const recarregou =
            await carregarUsuarios();

        controlarOperacao(false);

        if (!acessoAutorizado) {

            return;
        }

        if (!recarregou) {

            mostrarAlerta(

                "O usuário foi cadastrado, mas não foi possível atualizar os registros. Recarregue a página e confira seu perfil.",

                "warning"
            );

            return;
        }

        // Cadastro e qualificação concluídos

        if (

            qualificarComoEstagiario &&

            perfilAlterado

        ) {

            mostrarAlerta(

                `${dados.name} foi cadastrado e qualificado como estagiário com sucesso!`,

                "success"
            );

            return;
        }

        // Cadastro concluído, mas promoção falhou

        if (

            qualificarComoEstagiario &&

            !perfilAlterado

        ) {

            mostrarAlerta(

                `${dados.name} foi cadastrado, mas a qualificação não foi confirmada. Confira o perfil na tabela antes de tentar novamente.`,

                "warning"
            );

            return;
        }

        // Cadastro de usuário comum

        mostrarAlerta(

            `${dados.name} foi cadastrado com sucesso!`,

            "success"
        );
    }
);

// ==========================================
// 23. LIMPAR MODAL AO FECHAR
// ==========================================

elementos.modalNovoUsuario.addEventListener(

    "hidden.bs.modal",

    () => {

        elementos.formNovoUsuario.reset();

        limparMensagemCadastro();
    }
);

// Impedir abertura sem autorização

elementos.modalNovoUsuario.addEventListener(

    "show.bs.modal",

    evento => {

        if (

            !acessoAutorizado ||

            !listaValida ||

            operacaoEmAndamento

        ) {

            evento.preventDefault();
        }
    }
);

// ==========================================
// 24. FILTROS E BUSCA
// ==========================================

elementos.busca.addEventListener(

    "input",

    renderizarTabela

);

elementos.filtro.addEventListener(

    "change",

    renderizarTabela

);

// ==========================================
// 25. AUTENTICAR ADMINISTRADOR
// GET /user/me
// ==========================================

async function iniciar() {

    controlarOperacao(true);

    const token = sessionStorage.getItem(

        "access_token"

    );

    if (!token) {

        sair();

        return;
    }

    try {

        const usuario = await apiRequest(

            ROTA_USUARIO_ATUAL

        );

        // Verificar administrador e status

        if (

            !usuario ||

            usuario.role !== ROLE_ADMIN ||

            !usuarioAtivo(usuario)

        ) {

            sair();

            return;
        }

        administradorAutenticado = usuario;

        acessoAutorizado = true;

        elementos.nomeAdmin.textContent =

            `Olá, ${usuario.name || "Administrador"}`;

        await carregarUsuarios();

    } catch (erro) {

        acessoAutorizado = false;

        if (

            erro.status === 401 ||

            erro.status === 403

        ) {

            sair();

            return;
        }

        elementos.nomeAdmin.textContent =

            "Erro ao carregar administrador";

        mostrarAlerta(

            erro.message ||

            "Não foi possível iniciar o painel.",

            "danger"
        );

    } finally {

        controlarOperacao(false);
    }
}

// ==========================================
// 26. INICIALIZAR APLICAÇÃO
// ==========================================

iniciar();