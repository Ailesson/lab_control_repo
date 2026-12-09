import { apiRequest } from "./api.js";

// ==========================================
// ELEMENTOS DO HTML
// ==========================================

const formulario = document.getElementById("formAtualizacaoSenha");

const novaSenha = document.getElementById("novaSenha");

const confirmarSenha = document.getElementById("confirmarSenha");

const mensagem = document.getElementById("mensagemAtualizacao");

const btnAtualizar = document.getElementById("btnAtualizarSenha");

const mostrarSenhas = document.getElementById("mostrarSenhas");

const themeToggleBtn = document.getElementById("themeToggle");

const body = document.body;

// ==========================================
// CONFIGURAÇÕES
// ==========================================

const ROTA_ATUALIZACAO = "/user/senha/redefinir";

const LOGIN_URL = "./login.html";

let enviando = false;
let concluido = false;

// ==========================================
// CAPTURAR TOKEN DA URL
// ==========================================

const parametros = new URLSearchParams(
    window.location.hash.substring(1)
);

const token = parametros.get("token");

// Remover token da barra de endereço
// após armazená-lo na memória

if (token) {

    window.history.replaceState(
        null,
        "",
        window.location.pathname
    );
}

// ==========================================
// EXIBIR MENSAGENS
// ==========================================

function mostrarMensagem(texto, tipo = "success") {

    mensagem.className = `alert alert-${tipo}`;

    mensagem.textContent = texto;
}

// ==========================================
// VERIFICAR PRESENÇA DO TOKEN
// ==========================================

function verificarToken() {

    if (!token) {

        mostrarMensagem(
            "Link inválido. Solicite um novo link de recuperação de senha.",
            "danger"
        );

        novaSenha.disabled = true;

        confirmarSenha.disabled = true;

        btnAtualizar.disabled = true;

        mostrarSenhas.disabled = true;

        return false;
    }

    btnAtualizar.disabled = false;

    return true;
}

// ==========================================
// MOSTRAR OU OCULTAR SENHAS
// ==========================================

mostrarSenhas.addEventListener("change", () => {

    const tipo = mostrarSenhas.checked
        ? "text"
        : "password";

    novaSenha.type = tipo;

    confirmarSenha.type = tipo;
});

// ==========================================
// LIMPAR VALIDAÇÕES
// ==========================================

[novaSenha, confirmarSenha].forEach(campo => {

    campo.addEventListener("input", () => {

        novaSenha.classList.remove("is-invalid");

        confirmarSenha.classList.remove("is-invalid");

        if (token && !concluido) {

            mensagem.className = "alert d-none";
        }
    });
});

// ==========================================
// ATUALIZAR SENHA
// ==========================================

formulario.addEventListener("submit", async evento => {

    evento.preventDefault();

    if (enviando || concluido || !token) return;

    const senha = novaSenha.value;

    const confirmacao = confirmarSenha.value;

    // ======================================
    // VALIDAR TAMANHO DA SENHA
    // ======================================

    if (senha.length < 8) {

        novaSenha.classList.add("is-invalid");

        mostrarMensagem(
            "A senha deve conter pelo menos 8 caracteres.",
            "warning"
        );

        return;
    }

    // ======================================
    // VALIDAR CONFIRMAÇÃO
    // ======================================

    if (senha !== confirmacao) {

        confirmarSenha.classList.add("is-invalid");

        mostrarMensagem(
            "As senhas não coincidem.",
            "warning"
        );

        return;
    }

    // ======================================
    // MONTAR DADOS DA REQUISIÇÃO
    // ======================================

    const dados = {

        token: token,

        nova_senha: senha,

        confirmar_senha: confirmacao
    };

    // ======================================
    // BLOQUEAR ENVIOS SIMULTÂNEOS
    // ======================================

    enviando = true;

    btnAtualizar.disabled = true;

    novaSenha.disabled = true;

    confirmarSenha.disabled = true;

    mostrarSenhas.disabled = true;

    btnAtualizar.textContent = "Atualizando...";

    mensagem.className = "alert d-none";

    try {

        // ==================================
        // ENVIAR DADOS AO BACKEND
        // ==================================

        await apiRequest(
            ROTA_ATUALIZACAO,
            {
                method: "POST",

                body: JSON.stringify(dados)
            }
        );

        concluido = true;

        mostrarMensagem(
            "Senha atualizada com sucesso! Você será redirecionado para o login.",
            "success"
        );

        formulario.reset();

        novaSenha.type = "password";

        confirmarSenha.type = "password";

        btnAtualizar.textContent = "Senha Atualizada";

        // ==================================
        // REDIRECIONAR PARA LOGIN
        // ==================================

        setTimeout(() => {

            window.location.replace(LOGIN_URL);

        }, 2500);

    } catch (erro) {

        mostrarMensagem(
            erro.message ||
            "Não foi possível atualizar a senha.",
            "danger"
        );

    } finally {

        enviando = false;

        if (!concluido) {

            btnAtualizar.disabled = false;

            novaSenha.disabled = false;

            confirmarSenha.disabled = false;

            mostrarSenhas.disabled = false;

            btnAtualizar.textContent = "Atualizar Senha";
        }
    }
});

// ==========================================
// ATUALIZAR LOGOS CONFORME O TEMA
// ==========================================

function atualizarLogos() {

    const isLight = body.classList.contains(
        "light-theme"
    );

    const logos = document.querySelectorAll(
        "#logoUfam, #logoFeec, #logoPpgee"
    );

    logos.forEach(logo => {

        const novaSrc = isLight
            ? logo.getAttribute("data-light")
            : logo.getAttribute("data-dark");

        if (novaSrc) {

            logo.src = novaSrc;
        }
    });
}

// ==========================================
// APLICAR TEMA SALVO
// ==========================================

if (localStorage.getItem("theme") === "light") {

    body.classList.add("light-theme");

    themeToggleBtn.textContent = "🌙";
}

atualizarLogos();

// ==========================================
// ALTERNAR TEMA
// ==========================================

themeToggleBtn.addEventListener("click", () => {

    body.classList.toggle("light-theme");

    if (body.classList.contains("light-theme")) {

        localStorage.setItem("theme", "light");

        themeToggleBtn.textContent = "🌙";

    } else {

        localStorage.setItem("theme", "dark");

        themeToggleBtn.textContent = "☀️";
    }

    atualizarLogos();
});

// ==========================================
// INICIALIZAÇÃO
// ==========================================

verificarToken();