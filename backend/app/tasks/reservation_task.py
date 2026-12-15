import asyncio
import logging

from app.core.database import SessionLocal

from app.services import (
    reservation_service,
    waiting_list_service
)

logger = logging.getLogger("uvicorn.error")

INTERVALO_VERIFICACAO = 60

def executar_verificacao():

    # ======================================
    # VERIFICAR RESERVAS ATRASADAS
    # ======================================

    with SessionLocal() as db:

        quantidade = (
            reservation_service.verificar_atrasos(db)
        )

        if quantidade > 0:

            logger.info(
                "%s reserva(s) atualizada(s) para atrasado.",
                quantidade
            )

    # ======================================
    # PROCESSAR FILA DE ESPERA
    # ======================================

    with SessionLocal() as db:

        convertidas = (
            waiting_list_service.verificar_fila(db)
        )

        if convertidas > 0:

            logger.info(
                "%s solicitação(ões) convertida(s) em reserva.",
                convertidas
            )

    # ======================================
    # NOTIFICAR USUÁRIOS DA FILA
    # ======================================

    with SessionLocal() as db:

        notificacoes_fila = (
            waiting_list_service.verificar_notificacoes(db)
        )

        if notificacoes_fila > 0:

            logger.info(
                "%s usuário(s) da fila notificado(s).",
                notificacoes_fila
            )

    # ======================================
    # NOTIFICAÇÕES DE DEVOLUÇÃO
    # ======================================

    with SessionLocal() as db:

        notificacoes = (
            reservation_service.verificar_notificacoes(db)
        )

        if notificacoes > 0:

            logger.info(
                "%s notificação(ões) de devolução enviada(s).",
                notificacoes
            )

async def monitorar_atrasos(
    parar: asyncio.Event
):

    logger.info(
        "Monitoramento de reservas e filas iniciado."
    )

    while not parar.is_set():

        try:

            await asyncio.to_thread(
                executar_verificacao
            )

        except Exception:

            logger.exception(
                "Erro ao verificar reservas e filas."
            )

        try:

            await asyncio.wait_for(

                parar.wait(),

                timeout=INTERVALO_VERIFICACAO
            )

        except asyncio.TimeoutError:

            pass

    logger.info(
        "Monitoramento de reservas e filas encerrado."
    )