from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException, status

from sqlalchemy import text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models import (
    WaitingList,
    WaitingStatus,
    Reservation,
    ReservationStatus,
    User
)

from app.schemas import (
    WaitingListCreate,
    WaitingListResponse
)

from app.repositories import (
    waiting_list_repository,
    component_repository,
    user_repository
)

from app.services import (
    component_service,
    reservation_service,
    email_service
)

PRAZO_MAXIMO_ESPERA = 30

def horario_atual():

    return datetime.now(
        ZoneInfo("America/Manaus")
    ).replace(tzinfo=None)

# ==========================================
# CALCULAR POSIÇÕES NA FILA
# ==========================================

def calcular_posicoes(db: Session):

    fila = waiting_list_repository.get_waiting(db)

    contadores = {}

    posicoes = {}

    for waiting in fila:

        component_id = waiting.component_id

        contadores[component_id] = (
            contadores.get(component_id, 0) + 1
        )

        posicoes[waiting.id] = contadores[component_id]

    return posicoes

def montar_resposta(
    waiting: WaitingList,
    posicoes: dict
):

    resposta = WaitingListResponse.model_validate(
        waiting
    )

    resposta.posicao = posicoes.get(waiting.id)

    return resposta

# ==========================================
# ENTRAR NA FILA
# ==========================================

def create_waiting(
    db: Session,
    waiting_data: WaitingListCreate,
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

        # Verificar bloqueios, punições e atrasos

        reservation_service.autorizar(db, user)

        # Buscar equipamento pelo código

        component = component_repository.get_by_id(
            db,
            waiting_data.component_id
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

        # Validar quantidade solicitada

        if waiting_data.quantity > component.quantity:

            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    "A quantidade solicitada é maior "
                    "que o estoque total."
                )
            )

        # Verificar duplicidade

        existing = waiting_list_repository.get_existing(
            db,
            user.id,
            component.id
        )

        if existing is not None:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Você já está na fila deste equipamento."
            )

        # Verificar estoque e existência de fila

        disponivel = (
            component_service.quantity_component_available(
                db,
                component.component_id
            )
        )

        fila = (
            waiting_list_repository.get_waiting_by_component(
                db,
                component.id
            )
        )

        if (
            disponivel >= waiting_data.quantity
            and not fila
        ):

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=(
                    "Equipamento disponível. "
                    "Realize uma reserva normal."
                )
            )

        # Criar solicitação

        waiting = WaitingList(

            user_id=user.id,

            component_id=component.id,

            quantity=waiting_data.quantity,

            duration_days=waiting_data.duration_days,

            justificativa=waiting_data.justificativa,

            obs=waiting_data.obs,

            created_at=horario_atual(),

            status=WaitingStatus.WAITING.value
        )

        waiting_list_repository.create(
            db,
            waiting
        )

        posicoes = calcular_posicoes(db)

        resposta = montar_resposta(
            waiting,
            posicoes
        )

        db.commit()

        return resposta

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Não foi possível registrar a entrada na fila."
        )

    except Exception:

        db.rollback()

        raise

# ==========================================
# CONSULTAR FILAS DO USUÁRIO
# ==========================================

def get_my_waiting(
    db: Session,
    current_user: User
):

    filas = waiting_list_repository.get_by_user(
        db,
        current_user.id
    )

    posicoes = calcular_posicoes(db)

    return [

        montar_resposta(waiting, posicoes)

        for waiting in filas
    ]

# ==========================================
# CONSULTAR TODAS AS FILAS
# ==========================================

def get_all_waiting(db: Session):

    filas = waiting_list_repository.get_all(db)

    posicoes = calcular_posicoes(db)

    return [

        montar_resposta(waiting, posicoes)

        for waiting in filas
    ]

# ==========================================
# CONSULTAR POSIÇÃO DO USUÁRIO
# ==========================================

def get_position(
    db: Session,
    component_id: str,
    current_user: User
):

    component = component_repository.get_by_id(
        db,
        component_id
    )

    if component is None:

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Componente não encontrado."
        )

    fila = (
        waiting_list_repository.get_waiting_by_component(
            db,
            component.id
        )
    )

    for posicao, waiting in enumerate(fila, start=1):

        if waiting.user_id == current_user.id:

            return {

                "waiting_id": waiting.id,

                "component_id": component.component_id,

                "component_name": component.name,

                "posicao": posicao,

                "total_fila": len(fila)
            }

    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Você não está na fila deste equipamento."
    )

# ==========================================
# CANCELAR PARTICIPAÇÃO NA FILA
# ==========================================

def cancelar(
    db: Session,
    waiting_id: int,
    current_user: User
):

    user_id = current_user.id

    db.rollback()

    try:
       
        if db.get_bind().dialect.name == "sqlite":
	        db.execute(text("BEGIN IMMEDIATE"))

        waiting = waiting_list_repository.get_by_id(
            db,
            waiting_id
        )

        if waiting is None or waiting.user_id != user_id:

            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Solicitação não encontrada."
            )

        if waiting.status != WaitingStatus.WAITING.value:

            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Esta solicitação não pode ser cancelada."
            )

        waiting.status = WaitingStatus.CANCELLED.value

        waiting_list_repository.update(
            db,
            waiting
        )

        resposta = montar_resposta(
            waiting,
            {}
        )

        db.commit()

        return resposta

    except Exception:

        db.rollback()

        raise

# ==========================================
# PROCESSAR FILA AUTOMATICAMENTE
# ==========================================

def verificar_fila(db: Session) -> int:

    quantidade_convertida = 0

    componentes_aguardando = set()

    try:
        if db.get_bind().dialect.name == "sqlite":
            db.execute(text("BEGIN IMMEDIATE"))

        fila = waiting_list_repository.get_waiting(db)

        agora = horario_atual()

        for waiting in fila:

            # ==================================
            # VERIFICAR PRAZO MÁXIMO DE ESPERA
            # ==================================

            limite = waiting.created_at + timedelta(
                days=PRAZO_MAXIMO_ESPERA
            )

            if agora >= limite:

                waiting.status = WaitingStatus.EXPIRED.value

                continue

            # ==================================
            # VERIFICAR USUÁRIO
            # ==================================

            user = user_repository.get_by_id(
                db,
                waiting.user_id
            )

            if user is None or not user.is_active:

                waiting.status = WaitingStatus.CANCELLED.value

                continue

            try:

                reservation_service.autorizar(
                    db,
                    user
                )

            except HTTPException as erro:
                if erro.status_code == 403:
                    waiting.status = (
                        WaitingStatus.CANCELLED.value
                    )
                    continue

                raise

            component = waiting.component

            if (
                component is None
                or not component.is_active
                or waiting.quantity > component.quantity
            ):
                waiting.status = WaitingStatus.CANCELLED.value
                continue


            if waiting.component_id in componentes_aguardando:
                continue

            disponivel = (
                component_service.quantity_component_available(
                    db,
                    component.component_id
                )
            )
            if disponivel < waiting.quantity:
                componentes_aguardando.add(
                    waiting.component_id
                )
                continue

            reservation = Reservation(
                user_id=waiting.user_id,
                component_id=waiting.component_id,
                quantity=waiting.quantity,
                loan_date=agora,
                expected_return_date=(
                    agora + timedelta(
                        days=waiting.duration_days
                    )
                ),
                justificativa=waiting.justificativa,
                Obs=waiting.obs,
                status=ReservationStatus.RESERVED.value
            )
            db.add(reservation)
            db.flush()

            waiting.status = WaitingStatus.CONVERTED.value
            waiting.reservation_id = reservation.id
            db.flush()
            quantidade_convertida += 1
        db.commit()
        return quantidade_convertida

    except Exception:
        db.rollback()
        raise


def verificar_notificacoes(db: Session) -> int:
    filas = (
        waiting_list_repository.get_pending_notifications(
            db
        )
    )
    quantidade = 0

    for waiting in filas:
        db.refresh(waiting)

        if waiting.notified_at is not None:
            continue

        if waiting.reservation is None:
            continue

        if waiting.reservation.status not in [
            ReservationStatus.RESERVED.value,
            ReservationStatus.CONFIRMED.value
        ]:

            continue

        if (
            waiting.reservation.expected_return_date
            <= horario_atual()
        ):
            continue

        enviado = email_service.notificar_fila_espera(
            waiting
        )

        if enviado:
            waiting.notified_at = horario_atual()
            db.commit()
            quantidade += 1
    return quantidade
