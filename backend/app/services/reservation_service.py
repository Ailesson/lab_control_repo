from datetime import datetime, timezone, timedelta
from zoneinfo import ZoneInfo

from app.services.image_service import salvar_imagem
from fastapi import HTTPException, status, UploadFile, File
from sqlalchemy.orm import Session

from app.models import Reservation, User, ReservationStatus, Status
from app.schemas import ReservationCreate, ReservationResponse
from app.repositories import reservation_repository, component_repository, user_repository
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


    return autorizado



def create_reservation(
    db: Session,
    reservation_data: ReservationCreate,
    current_user: User
):
    autorizado = autorizar(db, current_user)
    
    quantity = component_service.quantity_component_available(db, reservation_data.component_id)

    if quantity < reservation_data.quantity:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Quantidade solicitada maior do que em estoque!"
        ) 

    component = component_repository.get_by_id(db, reservation_data.component_id)

    loan_date = datetime.now(ZoneInfo("America/Manaus"))

    reservation = Reservation(
        user_id = current_user.id,
        component_id = component.id,
        quantity= reservation_data.quantity,
        loan_date = loan_date,
        expected_return_date = reservation_data.expected_return_date.astimezone(ZoneInfo("America/Manaus")),
        justificativa = reservation_data.justificativa,
        Obs = reservation_data.Obs
    )

    return reservation_repository.create(db, reservation)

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


async def devolver_emprestar(
    db: Session,
    reservation_id: int,
    novo_status: str,
    obs: str,
    file: UploadFile = File(...)      
):

    reservation = reservation_repository.get_by_id(db, reservation_id)

    if reservation is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Reserva não encontrada"
        )

    image_url = await salvar_imagem(file)

    if novo_status =="Emprestar":
        reservation.status = ReservationStatus.BORROWED.value
        reservation.obs_retirada = obs
        reservation.image_retirada = image_url
        reservation.retirada_date = datetime.now(ZoneInfo("America/Manaus"))
        

    if novo_status =="Devolver":
        reservation.status = ReservationStatus.RETURNED.value
        reservation.obs_return = obs
        reservation.image_return = image_url
        reservation.return_date = datetime.now(ZoneInfo("America/Manaus"))

    return reservation_repository.update(db, reservation)


def verificar_atrasos(db: Session):
    agora = datetime.now(ZoneInfo("America/Manaus")).replace(tzinfo=None)

    return reservation_repository.atualizar_reservas_atrasadas(db,agora)

