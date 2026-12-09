import smtplib
import ssl
import logging

from app.models import Reservation, ReservationStatus, User, WaitingList

from email.message import EmailMessage
from email.utils import formataddr

from app.core.config import settings


logger = logging.getLogger(__name__)


def enviar_email(
    destinatario: str,
    assunto: str,
    mensagem: str
) -> bool:

    try:

        email = EmailMessage()

        email["From"] = formataddr((
            settings.SMTP_FROM_NAME,
            settings.SMTP_FROM
        ))

        email["To"] = destinatario

        email["Subject"] = assunto

        email.set_content(mensagem)

        contexto = ssl.create_default_context()

        with smtplib.SMTP(
            settings.SMTP_HOST,
            settings.SMTP_PORT,
            timeout=15
        ) as servidor:

            servidor.ehlo()

            servidor.starttls(context=contexto)

            servidor.ehlo()

            servidor.login(
                settings.SMTP_USER,
                settings.SMTP_PASSWORD
            )

            servidor.send_message(email)

        logger.info(
            "E-mail de notificação enviado ao servidor SMTP."
        )

        return True

    except Exception:

        logger.exception(
            "Erro ao enviar e-mail de notificação."
        )

        return False



def notificar_status_reserva(
    reserva: Reservation
):
    if reserva.status ==ReservationStatus.CONFIRMED.value:
        assunto = (
            f"Reserva #{reserva.id} aprovada - "
            "Almoxarifado UFAM"
        )

        mensagem = f"""
Olá, {reserva.user_name}!

Informamos que sua solicitação de reserva foi APROVADA.

DADOS DA RESERVA

Número da reserva: {reserva.id}
Equipamento: {reserva.component_name}
Código: {reserva.component_code}
Quantidade: {reserva.quantity}
Status: Aprovado
Devolução prevista: {reserva.expected_return_date or "Não informada"}

Seu equipamento está aguardando retirada.

Dirija-se ao Almoxarifado do Laboratório de Energia
e Controle para realizar a retirada.

Em caso de dúvidas, entre em contato com a administração.

Atenciosamente,

Almoxarifado do Laboratório de Energia e Controle
Universidade Federal do Amazonas - UFAM

Esta é uma mensagem automática.
"""

    elif reserva.status==ReservationStatus.REFUSED.value:

        assunto = (
            f"Reserva #{reserva.id} recusada - "
            "Almoxarifado UFAM"
        )

        mensagem = f"""
Olá, {reserva.user_name}!

Informamos que sua solicitação de reserva foi RECUSADA.

DADOS DA RESERVA

Número da reserva: {reserva.id}
Equipamento: {reserva.component_name}
Código: {reserva.component_code}
Quantidade: {reserva.quantity}
Status: Recusado

Caso necessite de mais informações sobre a solicitação,
entre em contato com a administração do almoxarifado.

Você também poderá realizar uma nova solicitação
através do sistema.

Atenciosamente,

Almoxarifado do Laboratório de Energia e Controle
Universidade Federal do Amazonas - UFAM

Esta é uma mensagem automática.
"""


    else:

        return False

    return enviar_email(
        destinatario=reserva.user_email,
        assunto=assunto,
        mensagem=mensagem
    )


def recuperar_senha(
        user: User,
        link: str
):
   assunto = "Redefinição de senha – Almoxarifado UFAM"
   mensagem = f""""
   Olá, {user.name}!

    Recebemos uma solicitação de redefinição de senha da sua conta no Sistema de Almoxarifado do Laboratório de Energia e Controle.

    Para cadastrar uma nova senha, acesse o link abaixo:

    {link}

    INFORMAÇÕES DE SEGURANÇA

    - O link é pessoal, temporário e de uso único.
    - Não compartilhe este link com outras pessoas.
    - Caso você não tenha solicitado a redefinição de senha, ignore este e-mail. Sua senha atual permanecerá inalterada.

    Em caso de dúvidas, entre em contato com a administração do almoxarifado.

    Atenciosamente,

    Almoxarifado do Laboratório de Energia e Controle
    Universidade Federal do Amazonas - UFAM

    Esta é uma mensagem automática.
    Por favor, não responda a este e-mail.
"""

   return enviar_email(
           destinatario=user.email,
           assunto=assunto,
           mensagem=mensagem
       )



def notificar_devolucao_proxima(reserva: Reservation) -> bool:

    assunto = (
        f"Lembrete de devolução - Reserva #{reserva.id} - "
        "Almoxarifado UFAM"
    )

    prazo = reserva.expected_return_date.strftime(
        "%d/%m/%Y às %H:%M"
    )

    mensagem = f"""
Olá, {reserva.user_name}!

Informamos que o prazo de devolução do equipamento
emprestado termina nas próximas 24 horas.

DADOS DO EMPRÉSTIMO

Número da reserva: {reserva.id}
Equipamento: {reserva.component_name}
Código: {reserva.component_code}
Quantidade: {reserva.quantity}
Devolução prevista: {prazo}
Status: Emprestado

Solicitamos que realize a devolução do equipamento
dentro do prazo estabelecido, evitando pendências
e restrições para novas reservas.

Em caso de dúvidas, entre em contato com a
administração do almoxarifado.

Atenciosamente,

Almoxarifado do Laboratório de Energia e Controle
Universidade Federal do Amazonas - UFAM

Esta é uma mensagem automática.
"""

    return enviar_email(
        destinatario=reserva.user_email,
        assunto=assunto,
        mensagem=mensagem
    )


def notificar_devolucao_atrasada(reserva: Reservation) -> bool:

    assunto = (
        f"Devolução em atraso - Reserva #{reserva.id} - "
        "Almoxarifado UFAM"
    )

    prazo = reserva.expected_return_date.strftime(
        "%d/%m/%Y às %H:%M"
    )

    mensagem = f"""
Olá, {reserva.user_name}!

Identificamos que o prazo de devolução do equipamento
emprestado foi ultrapassado.

DADOS DO EMPRÉSTIMO

Número da reserva: {reserva.id}
Equipamento: {reserva.component_name}
Código: {reserva.component_code}
Quantidade: {reserva.quantity}
Prazo de devolução: {prazo}
Status: Atrasado

Solicitamos que realize a devolução do equipamento
o mais breve possível.

Enquanto houver empréstimos em atraso, novas
solicitações de reserva não serão permitidas.

Após a regularização de todas as pendências,
novas reservas poderão ser solicitadas, desde que
seu usuário esteja autorizado.

Em caso de dúvidas, entre em contato com a
administração do almoxarifado.

Atenciosamente,

Almoxarifado do Laboratório de Energia e Controle
Universidade Federal do Amazonas - UFAM

Esta é uma mensagem automática.
"""

    return enviar_email(
        destinatario=reserva.user_email,
        assunto=assunto,
        mensagem=mensagem
    )   

def notificar_fila_espera(
    waiting: WaitingList
) -> bool:

    assunto = (
        "Equipamento disponível - "
        "Almoxarifado UFAM"
    )

    mensagem = f"""
Olá, {waiting.user_name}!

Informamos que o equipamento solicitado por você
na fila de espera encontra-se disponível.

Sua solicitação foi convertida automaticamente
em uma reserva.

DADOS DA RESERVA

Número da reserva: {waiting.reservation_id}
Equipamento: {waiting.component_name}
Código: {waiting.component_code}
Quantidade: {waiting.quantity}
Período solicitado: {waiting.duration_days} dia(s)
Devolução prevista: {
    waiting.reservation.expected_return_date.strftime(
        "%d/%m/%Y às %H:%M"
    )
}
Status atual: {waiting.reservation.status}

Acesse o sistema de almoxarifado para acompanhar
a situação da sua reserva.

Caso a reserva esteja pendente de aprovação,
aguarde a confirmação da administração antes
de realizar a retirada do equipamento.

{settings.FRONTEND_URL.rstrip('/')}

Atenciosamente,

Almoxarifado do Laboratório de Energia e Controle
Universidade Federal do Amazonas - UFAM

Esta é uma mensagem automática.
Por favor, não responda a este e-mail.
"""

    return enviar_email(

        destinatario=waiting.user_email,

        assunto=assunto,

        mensagem=mensagem
    )