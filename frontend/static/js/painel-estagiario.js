import { apiRequest } from "./api.js";

// ==========================================
// ELEMENTOS DO HTML
// ==========================================

const nomeEstagiario = document.getElementById(
    "nomeEstagiario"
);

const btnSair = document.getElementById(
    "btnSairEstagiario"
);

const mensagemPainel = document.getElementById(
    "mensagemPainel"
);

const modulosEstagiario = document.getElementById(
    "modulosEstagiario"
);

// ==========================================
// ROTAS
// ==========================================

const ROTA_USUARIO = "/user/me";

const PAGINA_LOGIN = "./login_estagiario.html";

// ==========================================
// EXIBIR MENSAGENS
// ==========================================

function mostrarMensagem(texto, tipo = "danger") {

    mensagemPainel.textContent = texto;

    mensagemPainel.className = `alert alert-${tipo}`;
}

// ==========================================
// ENCERRAR SESSÃO
// ==========================================

function logout() {

    sessionStorage.removeItem("access_token");

    window.location.replace(PAGINA_LOGIN);
}

// ==========================================
// VERIFICAR USUÁRIO AUTENTICADO
// ==========================================

async function carregarEstagiario() {

    const token = sessionStorage.getItem(
        "access_token"
    );

    if (!token) {

        logout();

        return;
    }

    try {

        const usuario = await apiRequest(
            ROTA_USUARIO
        );

        const role = String(
            usuario.role ?? ""
        ).trim().toLowerCase();

        const statusUsuario = String(
            usuario.status ?? ""
        ).trim().toLowerCase();

        // ==================================
        // VERIFICAR PERMISSÕES
        // ==================================

        if (
            role !== "control" ||
            usuario.is_active !== true ||
            statusUsuario === "bloqueado" ||
            statusUsuario === "inativo"
        ) {

            logout();

            return;
        }

        // ==================================
        // EXIBIR NOME DO ESTAGIÁRIO
        // ==================================

        nomeEstagiario.textContent = usuario.name;

        mensagemPainel.className = "alert d-none";

        modulosEstagiario.hidden = false;

    } catch (erro) {

        console.error(
            "Erro ao carregar painel do estagiário:",
            erro
        );

        modulosEstagiario.hidden = true;

        if (
            erro.status === 401 ||
            erro.status === 403
        ) {

            logout();

            return;
        }

        nomeEstagiario.textContent = "Indisponível";

        mostrarMensagem(
            "Não foi possível carregar os dados do estagiário."
        );
    }
}

// ==========================================
// EVENTO DE LOGOUT
// ==========================================

btnSair.addEventListener("click", logout);

// ==========================================
// INICIALIZAÇÃO
// ==========================================

carregarEstagiario();