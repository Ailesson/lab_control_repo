
import { apiRequest } from "./api.js";

// ==========================================
// 1. CONFIGURAÇÕES
// ==========================================

const PAGINA_PAINEL = "./painel_estagiario.html";

const ROTA_LOGIN = "/auth/login/cpf";
const ROTA_USUARIO = "/user/me";

const formulario = document.getElementById(
    "form-login-estagiario"
);

const cpfInput = document.getElementById(
    "identificador"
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
// 2. MÁSCARA DO CPF
// ==========================================

cpfInput.addEventListener("input", () => {

    let cpf = cpfInput.value
        .replace(/\D/g, "")
        .slice(0, 11);

    cpf = cpf.replace(
        /(\d{3})(\d)/,
        "$1.$2"
    );

    cpf = cpf.replace(
        /(\d{3})(\d)/,
        "$1.$2"
    );

    cpf = cpf.replace(
        /(\d{3})(\d{1,2})$/,
        "$1-$2"
    );

    cpfInput.value = cpf;

    ocultarErro();
});

// ==========================================
// 3. EXIBIR MENSAGEM DE ERRO
// ==========================================

function mostrarErro(texto) {

    mensagemErro.textContent = texto;

    mensagemErro.classList.remove("d-none");
}

// ==========================================
// 4. OCULTAR MENSAGEM DE ERRO
// ==========================================

function ocultarErro() {

    mensagemErro.textContent = "";

    mensagemErro.classList.add("d-none");
}

// ==========================================
// 5. CONTROLAR CARREGAMENTO
// ==========================================

function controlarCarregamento(carregando) {

    autenticando = carregando;

    btnEntrar.disabled = carregando;

    cpfInput.disabled = carregando;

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
// 6. VERIFICAR PERMISSÃO DO USUÁRIO
// ==========================================

function verificarPermissao(usuario) {

    if (!usuario?.is_active) {

        throw new Error(
            "Sua conta está inativa. Contate o administrador."
        );
    }

    const role = String(
        usuario.role ?? ""
    ).trim().toLowerCase();

    const statusUsuario = String(
        usuario.status ?? ""
    ).trim().toLowerCase();

    // Verificar se o usuário está bloqueado
    // ou inativo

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
// 7. REALIZAR LOGIN
// ==========================================

formulario.addEventListener("submit", async evento => {

    evento.preventDefault();

    if (autenticando) return;

    ocultarErro();

    // ======================================
    // CAPTURAR DADOS DO FORMULÁRIO
    // ======================================

    // Remover a máscara do CPF

    const cpf = cpfInput.value.replace(/\D/g, "");

    const password = senhaInput.value;

    // ======================================
    // VALIDAR CAMPOS
    // ======================================

    if (cpf.length !== 11) {

        mostrarErro(
            "Informe um CPF válido."
        );

        return;
    }

    if (!password) {

        mostrarErro(
            "Informe sua senha."
        );

        return;
    }

    // ======================================
    // MONTAR DADOS DA REQUISIÇÃO
    // ======================================

    const dados = {
        cpf: cpf,
        password: password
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

        window.location.replace(
            PAGINA_PAINEL
        );

        loginConcluido = true;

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
                "CPF ou senha incorretos."
            );

        } else if (erro.status === 403) {

            mostrarErro(
                "Sua conta está inativa ou não possui acesso."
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
// 8. LIMPAR ERROS DURANTE A DIGITAÇÃO
// ==========================================

senhaInput.addEventListener(
    "input",
    ocultarErro
);