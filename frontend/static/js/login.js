import { apiRequest } from "./api.js";

const PAGINAS = {
    admin: "./painel_admin.html",
    control: "./painel_estagiario.html",
    user: "./painel.html"
};


const ROTA_LOGIN = "/auth/login/cpf";
const ROTA_USUARIO = "/user/me";


const form = document.getElementById("form-login");
const btnEntrar = document.getElementById("btn-entrar");
const erroLogin = document.getElementById("erro-login");

const cpfInput = document.getElementById("identificador");
const senhaInput = document.getElementById("senha");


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


function mostrarErro(mensagem) {

    erroLogin.textContent = mensagem;

    erroLogin.classList.remove("d-none");
}

// ==========================================
// REALIZAR LOGIN
// ==========================================

form.addEventListener("submit", async event => {

    event.preventDefault();

    erroLogin.textContent = "";

    erroLogin.classList.add("d-none");

    // Remover a máscara do CPF

    const cpf = cpfInput.value.replace(/\D/g, "");

    const password = senhaInput.value;

    // ======================================
    // VALIDAR CAMPOS
    // ======================================

    if (cpf.length !== 11) {

        mostrarErro("Informe um CPF válido.");

        return;
    }

    if (!password) {

        mostrarErro("Informe sua senha.");

        return;
    }

    // ======================================
    // DADOS DA REQUISIÇÃO
    // ======================================

    const body = {
        cpf: cpf,
        password: password
    };

    btnEntrar.disabled = true;

    btnEntrar.textContent = "ENTRANDO...";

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
        // VERIFICAR PERFIL
        // ==================================

        const role = String(
            usuario.role ?? ""
        ).trim().toLowerCase();

        const proximaPagina = PAGINAS[role];

        if (!proximaPagina) {

            throw new Error(
                `Perfil não configurado: ${role}`
            );
        }

        // ==================================
        // REDIRECIONAR USUÁRIO
        // ==================================

        window.location.replace(proximaPagina);

    } catch (error) {

        sessionStorage.removeItem("access_token");

        console.error("Erro durante o login:", error);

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

        btnEntrar.disabled = false;

        btnEntrar.textContent = "ENTRAR";
    }
});