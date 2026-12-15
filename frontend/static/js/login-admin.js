
import { apiRequest } from "./api.js";

// ==========================================
// 1. CONFIGURAÇÕES
// ==========================================

const PAGINA_ADMIN = "./painel_admin.html";

const ROTA_LOGIN = "/auth/login/cpf";
const ROTA_USUARIO = "/user/me";

const form = document.getElementById("form-login-admin");
const cpfInput = document.getElementById("identificador");
const senhaInput = document.getElementById("senhaAdmin");
const erroLogin = document.getElementById("erroLoginAdmin");

const btnEntrar = form.querySelector('button[type="submit"]');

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
});

// ==========================================
// 3. FUNÇÕES AUXILIARES
// ==========================================

function mostrarErro(mensagem) {

    erroLogin.textContent = mensagem;

    erroLogin.classList.remove("d-none");
}

function limparErro() {

    erroLogin.textContent = "";

    erroLogin.classList.add("d-none");
}

function alterarCarregamento(carregando) {

    btnEntrar.disabled = carregando;

    btnEntrar.textContent = carregando
        ? "ENTRANDO..."
        : "ENTRAR NA ADMINISTRAÇÃO";
}

// ==========================================
// 4. REALIZAR LOGIN ADMINISTRATIVO
// ==========================================

form.addEventListener("submit", async event => {

    event.preventDefault();

    limparErro();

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
    // DADOS DA REQUISIÇÃO
    // ======================================

    const body = {
        cpf: cpf,
        password: password
    };

    alterarCarregamento(true);

    sessionStorage.removeItem("access_token");

    try {

        // ==================================
        // AUTENTICAR USUÁRIO
        // ==================================

        const token = await apiRequest(

            ROTA_LOGIN,

            {
                method: "POST",

                body: JSON.stringify(body)
            }
        );

        if (!token?.access_token) {

            throw new Error(
                "A API não retornou um token de acesso."
            );
        }

        // ==================================
        // ARMAZENAR TOKEN JWT
        // ==================================

        sessionStorage.setItem(
            "access_token",
            token.access_token
        );

        // ==================================
        // CONSULTAR USUÁRIO
        // ==================================

        const usuario = await apiRequest(
            ROTA_USUARIO
        );

        if (!usuario?.is_active) {

            throw new Error(
                "Usuário inativo. Contate o administrador."
            );
        }

        // ==================================
        // VERIFICAR PERFIL ADMINISTRATIVO
        // ==================================

        const role = String(
            usuario.role ?? ""
        ).trim().toLowerCase();

        if (role !== "admin") {

            throw new Error(
                "Acesso negado. Sua conta não possui permissão de administrador."
            );
        }

        // ==================================
        // REDIRECIONAR ADMINISTRADOR
        // ==================================

        window.location.replace(PAGINA_ADMIN);

    } catch (error) {

        sessionStorage.removeItem("access_token");

        console.error(
            "Erro durante o login administrativo:",
            error
        );

        if (error.status === 401) {

            mostrarErro(
                "CPF ou senha incorretos."
            );

        } else if (error.status === 403) {

            mostrarErro(
                "Sua conta está inativa ou não possui acesso."
            );

        } else if (error.status === 429) {

            mostrarErro(
                "Muitas tentativas de acesso. Tente novamente mais tarde."
            );

        } else {

            mostrarErro(
                error.message ||
                "Não foi possível realizar o login."
            );
        }

        alterarCarregamento(false);
    }
});