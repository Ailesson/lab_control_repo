import { apiRequest } from "./api.js";

// ==========================================
// ELEMENTOS DO HTML
// ==========================================

const formulario = document.getElementById(
    "form-login-estagiario"
);

const matriculaInput = document.getElementById(
    "matriculaEstagiario"
);

const senhaInput = document.getElementById(
    "senhaEstagiario"
);

const mensagemErro = document.getElementById(
    "erroLoginEstagiario"
);

const btnEntrar = formulario.querySelector(
    'button[type="submit"]'
);

let autenticando = false;

// ==========================================
// ROTAS DO BACKEND
// ==========================================

const ROTA_LOGIN = "/auth/login/json";

const ROTA_USUARIO = "/user/me";

const PAGINA_PAINEL = "./painel_estagiario.html";

// ==========================================
// 1. EXIBIR MENSAGEM DE ERRO
// ==========================================

function mostrarErro(texto) {

    mensagemErro.textContent = texto;

    mensagemErro.className = "alert alert-danger";
}

// ==========================================
// 2. OCULTAR MENSAGEM DE ERRO
// ==========================================

function ocultarErro() {

    mensagemErro.textContent = "";

    mensagemErro.className = "alert alert-danger d-none";
}

// ==========================================
// 3. CONTROLAR CARREGAMENTO
// ==========================================

function controlarCarregamento(carregando) {

    autenticando = carregando;

    btnEntrar.disabled = carregando;

    matriculaInput.disabled = carregando;

    senhaInput.disabled = carregando;

    if (carregando) {

        btnEntrar.innerHTML = `
            <span
                class="spinner-border spinner-border-sm me-2"
                role="status"
                aria-hidden="true">
            </span>

            Autenticando...
        `;

    } else {

        btnEntrar.textContent = "Entrar como Estagiário";
    }
}

// ==========================================
// 4. VERIFICAR PERMISSÃO DO USUÁRIO
// ==========================================

function verificarPermissao(usuario) {

    const role = String(
        usuario.role ?? ""
    ).trim().toLowerCase();

    const statusUsuario = String(
        usuario.status ?? ""
    ).trim().toLowerCase();

    if (!usuario.is_active) {

        throw new Error(
            "Sua conta está inativa."
        );
    }

    if (
        statusUsuario === "bloqueado" ||
        statusUsuario === "inativo"
    ) {

        throw new Error(
            "Sua conta não possui acesso liberado."
        );
    }

    // Somente estagiários podem acessar esta área
    if (role !== "control") {

        throw new Error(
            "Você não possui permissão para acessar a área do estagiário."
        );
    }

    return true;
}

// ==========================================
// 5. REALIZAR LOGIN
// ==========================================

formulario.addEventListener("submit", async evento => {

    evento.preventDefault();

    if (autenticando) return;

    ocultarErro();

    // ======================================
    // CAPTURAR DADOS DO FORMULÁRIO
    // ======================================

    const identificacao = matriculaInput.value.trim();

    const senha = senhaInput.value;

    // ======================================
    // VALIDAR CAMPOS
    // ======================================

    if (!identificacao || !senha) {

        mostrarErro(
            "Preencha todos os campos."
        );

        return;
    }

    // ======================================
    // MONTAR DADOS DA REQUISIÇÃO
    // ======================================

    const dados = {

        username: identificacao,

        password: senha
    };

    controlarCarregamento(true);

    // Remover token de uma sessão anterior
    sessionStorage.removeItem("access_token");

    let loginConcluido = false;

    try {

        // ==================================
        // AUTENTICAR NO BACKEND
        // ==================================

        const resposta = await apiRequest(
            ROTA_LOGIN,
            {
                method: "POST",

                body: JSON.stringify(dados)
            }
        );

        // ==================================
        // VALIDAR TOKEN RECEBIDO
        // ==================================

        if (!resposta?.access_token) {

            throw new Error(
                "O servidor não retornou um token de acesso."
            );
        }

        // ==================================
        // ARMAZENAR TOKEN JWT
        // ==================================

        sessionStorage.setItem(
            "access_token",
            resposta.access_token
        );

        // ==================================
        // BUSCAR USUÁRIO AUTENTICADO
        // ==================================

        const usuario = await apiRequest(
            ROTA_USUARIO
        );

        // ==================================
        // VERIFICAR ROLE E STATUS
        // ==================================

        verificarPermissao(usuario);

        // ==================================
        // REDIRECIONAR PARA O PAINEL
        // ==================================

        loginConcluido = true;

        window.location.replace(
            PAGINA_PAINEL
        );

    } catch (erro) {

        // Remover token caso a autenticação
        // ou a autorização não seja concluída
        sessionStorage.removeItem(
            "access_token"
        );

        console.error(
            "Erro ao autenticar estagiário:",
            erro
        );

        if (erro.status === 401) {

            mostrarErro(
                "Matrícula, e-mail ou senha incorretos."
            );

        } else if (erro.status === 403) {

            mostrarErro(
                "Você não possui permissão para acessar esta área."
            );

        } else if (erro.status === 429) {

            mostrarErro(
                "Muitas tentativas de acesso. Tente novamente mais tarde."
            );

        } else {

            mostrarErro(
                erro.message ||
                "Não foi possível realizar o login."
            );
        }

    } finally {

        if (!loginConcluido) {

            controlarCarregamento(false);
        }
    }
});

// ==========================================
// 6. LIMPAR ERROS DURANTE A DIGITAÇÃO
// ==========================================

matriculaInput.addEventListener(
    "input",
    ocultarErro
);

senhaInput.addEventListener(
    "input",
    ocultarErro
);