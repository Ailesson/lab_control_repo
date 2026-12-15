from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.core.database import get_db

from app.dependencies.auth import (
    get_current_user,
    require_admin, require_control
)

from app.models import User

from app.schemas import (
    WaitingListCreate,
    WaitingListResponse
)

from app.services import waiting_list_service

router = APIRouter(

    prefix="/fila",

    tags=["Fila de Espera"]
)

@router.post(
    "/",
    response_model=WaitingListResponse,
    status_code=status.HTTP_201_CREATED
)
def create_waiting(

    waiting_data: WaitingListCreate,

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)
):

    return waiting_list_service.create_waiting(

        db,

        waiting_data,

        current_user
    )


@router.get(
    "/",
    response_model=list[WaitingListResponse]
)
def get_my_waiting(

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)
):

    return waiting_list_service.get_my_waiting(

        db,

        current_user
    )


@router.get(
    "/admin",
    response_model=list[WaitingListResponse]
)
def get_all_waiting(

    db: Session = Depends(get_db),

    control: User = Depends(require_control)
):

    return waiting_list_service.get_all_waiting(db)


@router.get("/posicao/{component_id}")
def get_position(

    component_id: str,

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)
):

    return waiting_list_service.get_position(

        db,

        component_id,

        current_user
    )


@router.patch(
    "/{waiting_id}/cancelar",
    response_model=WaitingListResponse
)
def cancelar(

    waiting_id: int,

    db: Session = Depends(get_db),

    current_user: User = Depends(get_current_user)
):

    return waiting_list_service.cancelar(

        db,

        waiting_id,

        current_user
    )