import asyncio
import logging

from app.core.database import SessionLocal
from app.services import reservation_service


logger = logging.getLogger("uvicorn.error")

INTERVALO_VERIFICACAO = 60

def executar_verificacao():

    with SessionLocal() as db:

        quantidade = reservation_service.verificar_atrasos(db)

        if quantidade > 0:

            logger.info(
                "%s reserva(s) atualizada(s) para atrasado.",
                quantidade
            )

        notificacoes = reservation_service.verificar_notificacoes(db)

        if notificacoes > 0:

            logger.info(
                "%s notificação(ões) enviada(s) por e-mail.",
                notificacoes
            )


async def monitorar_atrasos(parar: asyncio.Event):
    logger.info(
        "Monitoramento de reservas iniciado."
    )
    while not parar.is_set():
        try:
            await asyncio.to_thread(
                executar_verificacao
            )
        except Exception:
            logger.exception(
                "Erro ao verificar reservas atrasadas."
            )
        try:
            await asyncio.wait_for(
                parar.wait(),
                timeout=INTERVALO_VERIFICACAO
            )
        except asyncio.TimeoutError:
            pass
    logger.info(
        "Monitoramento de reservas encerrado."
    )