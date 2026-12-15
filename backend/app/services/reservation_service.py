from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo
from sqlalchemy import text

from app.services.image_service import salvar_imagem
from fastapi import HTTPException, status, UploadFile, File
from sqlalchemy.orm import Session

from app.models import Reservation, User, ReservationStatus, Status
from app.schemas import ReservationCreate, ReservationResponse
from app.repositories import reservation_repository, component_repository, user_repository, waiting_list_repository
from app.services import component_service, email_service


def autorizar(
    db: Session,
    user: User
):
    autorizado = True

    if user.status == Status.BLOCKED.value:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não pode fazer reservas pois seu usuário está Bloqueado!"
        ) 

    atrasados = reservation_repository.get_atrasados(db, user.id)

    if len(atrasados) > 0:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Você não pode fazer reservas pois possui empréstimos atrasados!"
        )

    agora = datetime.now(ZoneInfo("America/Manaus")).replace(tzinfo=None)

    if user.punicao is not None and user.punicao > agora:

        prazo = user.punicao.strftime("%d/%m/%Y às %H:%M")

        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=(
                f"Você está temporariamente impedido de realizar "
                f"novas reservas até {prazo}."
            )
        )


    return autorizado



def create_reservation(
    db: Session,
    reservation_data: ReservationCreate,
    current_user: User
):

    user_id = current_user.id

    db.rollback()

    try:

        if db.get_bind().dialect.name == "sqlite":
	        db.execute(text("BEGIN IMMEDIATE"))

        user = user_repository.get_by_id(
            db,
            user_id
        )

        if user is None or not user.is_active:

            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Usuário inativo."
            )

        autorizar(db, user)

        agora = datetime.now(
            ZoneInfo("America/Manaus")
        ).replace(tzinfo=None)

        maximo = agora + timedelta(days=7)

        data_devolucao = (
            reservation_data.expected_return_date
        )

        # ==================================
        # PADRONIZAR FUSO HORÁRIO
        # ==================================

        if data_devolucao.tzinfo is not None:

            data_devolucao = (
                data_devolucao.astimezone(
                    ZoneInfo("America/Manaus")
                ).replace(tzinfo=None)
            )

        # ==================================
        # VALIDAR DATA
        # ==================================

        if data_devolucao <= agora:

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A data de devolução deve ser futura."
            )

        if data_devolucao > maximo:

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="O prazo máximo de empréstimo é de 7 dias."
            )

        # ==================================
        # BUSCAR COMPONENTE
        # ==================================

        component = component_repository.get_by_id(

            db,

            reservation_data.component_id
        )

        if component is None:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Componente não encontrado."
            )

        if not component.is_active:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Componente inativo."
            )

        if (
            reservation_data.quantity <= 0
            or reservation_data.quantity > component.quantity
        ):

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Quantidade solicitada inválida."
            )

        # ==================================
        # VERIFICAR FILA DE ESPERA
        # ==================================

        fila = (
            waiting_list_repository.get_waiting_by_component(
                db,
                component.id
            )
        )

        if fila:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "Este equipamento possui uma fila de espera. "
                    "Entre na fila para solicitar uma reserva."
                )
            )

        # ==================================
        # VERIFICAR DISPONIBILIDADE
        # ==================================

        quantity = (
            component_service.quantity_component_available(
                db,
                reservation_data.component_id
            )
        )

        if quantity < reservation_data.quantity:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "Estoque insuficiente. "
                    "Você pode entrar na fila de espera."
                )
            )

        # ==================================
        # CRIAR RESERVA NORMAL
        # ==================================

        reservation = Reservation(

            user_id=user.id,

            component_id=component.id,

            quantity=reservation_data.quantity,

            loan_date=agora,

            expected_return_date=data_devolucao,

            justificativa=reservation_data.justificativa,

            Obs=reservation_data.Obs,

            status=ReservationStatus.RESERVED.value
        )

        return reservation_repository.create(

            db,

            reservation
        )

    except Exception:

        db.rollback()

        raise

def get_reservetions_current_user(
    db: Session,
    current_user: User
):
    reservation=current_user.reservations



    if reservation is None:
        raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reservas não encontrados"
        )
    return reservation



def get_reservations(
    db: Session
):
    reservations = reservation_repository.get_all(db)

    if reservations is None:
        raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reservas não encontrados"
        )

    return reservations

def get_reservations_control(
    db: Session
):
    reservations = reservation_repository.get_all(db)

    if reservations is None:
        raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reservas não encontrados"
        )
    reservations_control = []

    for reservation in reservations:
        if reservation.status != ReservationStatus.REFUSED.value or reservation.status != ReservationStatus.RETURNED.value or reservation.status != ReservationStatus.RESERVED.value:
            reservations_control.append(reservation)

    return reservations_control

def get_reservations_user(
    user_id: int,
    db: Session     
):
    user = user_repository.get_by_id(db,user_id)
    if user is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found"
            )
    return user.reservations

def get_reservations_solicitacao(
    db: Session
):
    reservations = reservation_repository.get_all(db)

    if reservations is None:
        raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Reservas não encontrados"
        )
    solicitacao = []
    for reserva in reservations:
         if reserva.status==ReservationStatus.RESERVED:
              solicitacao.append(reserva)

    return solicitacao


def devolution(
    db: Session,
    reservation_id: int    
):
    reservation = reservation_repository.get_by_id(db, reservation_id)

    if reservation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reserva não encontrada"
        )

    reservation.status = ReservationStatus.RETURNED.value

    return reservation_repository.update(db, reservation)

def update_status(
    db: Session,
    reservation_id: int,
    novo_status: str   
):
    reservation = reservation_repository.get_by_id(db, reservation_id)

    if reservation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reserva não encontrada"
        )

    if novo_status =="Aprovar":
        reservation.status = ReservationStatus.CONFIRMED.value
        

    if novo_status =="Recusar":
            reservation.status = ReservationStatus.REFUSED.value

    if novo_status =="Bloquear":
            reservation.status = ReservationStatus.BLOCKED.value

    reservation_updated = reservation_repository.update(db, reservation)

    if novo_status in ["Aprovar", "Recusar"]:

        email_service.notificar_status_reserva(
            reservation_updated
        )

    return reservation_updated


def punicao(
    reservation: Reservation,
    db: Session
) -> timedelta:

    user = user_repository.get_by_id(
        db, reservation.user_id
    )

    if user is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Usuário não encontrado"
        )

    agora = reservation.return_date

    atraso = agora - reservation.expected_return_date

    if atraso > timedelta(0):

        if user.punicao is None or user.punicao <= agora:

            user.punicao = agora + atraso

        else:

            user.punicao += atraso

    return atraso


    
async def devolver_emprestar(
    db: Session,
    reservation_id: int,
    novo_status: str,
    obs: str,
    file: UploadFile = File(...)
):

    reservation = reservation_repository.get_by_id(
        db, reservation_id
    )

    if reservation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reserva não encontrada"
        )

    agora = datetime.now(ZoneInfo("America/Manaus")).replace(tzinfo=None)

    if novo_status == "Emprestar":

        if reservation.status != ReservationStatus.CONFIRMED.value:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Esta reserva não permite retirada."
            )

        image_url = await salvar_imagem(file)

        reservation.status = ReservationStatus.BORROWED.value
        reservation.obs_retirada = obs
        reservation.image_retirada = image_url
        reservation.retirada_date = agora

    elif novo_status == "Devolver":

        if (
            reservation.status not in [
                ReservationStatus.BORROWED.value,
                ReservationStatus.LATE.value
            ]
            or reservation.return_date is not None
        ):
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Esta reserva não permite devolução."
            )

        image_url = await salvar_imagem(file)

        reservation.obs_return = obs
        reservation.image_return = image_url
        reservation.return_date = agora

        if agora > reservation.expected_return_date:

            reservation.status = ReservationStatus.RETURNED_LATE.value

            atraso = punicao(reservation, db)

        else:

            reservation.status = ReservationStatus.RETURNED.value

    else:

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Operação inválida."
        )

    return reservation_repository.update(db, reservation)


def verificar_atrasos(db: Session):
    agora = datetime.now(ZoneInfo("America/Manaus")).replace(tzinfo=None)

    return reservation_repository.atualizar_reservas_atrasadas(db,agora)


def verificar_notificacoes(db: Session) -> int:

    agora = datetime.now(ZoneInfo("America/Manaus")).replace(tzinfo=None)
    limite = agora + timedelta(days=1)
    reservas = reservation_repository.get_reservas_para_notificacao(db, agora, limite)

    quantidade = 0

    for reserva in reservas:
        db.refresh(reserva)
        agora = datetime.now(ZoneInfo("America/Manaus")).replace(tzinfo=None)

        limite = agora + timedelta(days=1)

        if reserva.return_date is not None:
            continue


        if (
            reserva.status == ReservationStatus.BORROWED.value
            and agora <= reserva.expected_return_date <= limite
            and reserva.aviso_devolucao_enviado_em is None
        ):

            enviado = email_service.notificar_devolucao_proxima(
                reserva
            )

            if enviado:

                reserva.aviso_devolucao_enviado_em = datetime.now(
                    ZoneInfo("America/Manaus")
                ).replace(tzinfo=None)

                db.commit()

                quantidade += 1


        elif (
            reserva.status == ReservationStatus.LATE.value
            and reserva.expected_return_date < agora
            and reserva.aviso_atraso_enviado_em is None
        ):

            enviado = email_service.notificar_devolucao_atrasada(
                reserva
            )

            if enviado:

                reserva.aviso_atraso_enviado_em = datetime.now(
                    ZoneInfo("America/Manaus")
                ).replace(tzinfo=None)

                db.commit()

                quantidade += 1

    return quantidade
