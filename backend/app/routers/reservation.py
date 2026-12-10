from typing import List

from fastapi import APIRouter,  Depends, status, UploadFile, File
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.dependencies.auth import get_current_user, require_admin, require_control

from app.schemas import ReservationCreate, ReservationResponse
from app.models import User
from app.services import reservation_service


router = APIRouter(prefix='/reservation', tags=["Reservas"])


@router.post("/", response_model = ReservationResponse, status_code=status.HTTP_201_CREATED)
def create_reservation(
    reservation_data: ReservationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return reservation_service.create_reservation(db, reservation_data, current_user)

@router.get("/", response_model=List[ReservationResponse], status_code=status.HTTP_200_OK)
def get_reservetions_current_user(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return reservation_service.get_reservetions_current_user(db,current_user)

@router.get("/admin", response_model=List[ReservationResponse], status_code=status.HTTP_200_OK)
def get_reservetions(
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    return reservation_service.get_reservations(db)

@router.get("/control", response_model=List[ReservationResponse], status_code=status.HTTP_200_OK)
def get_reservetions(
    db: Session = Depends(get_db),
    control: User = Depends(require_control)
):
    return reservation_service.get_reservations_control(db)

@router.get("/admin/user/{id}", response_model=List[ReservationResponse], status_code=status.HTTP_200_OK)
def get_reservetions_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin: User = Depends(require_admin)
):
    return reservation_service.get_reservations_user(user_id, db)


@router.get("/solicitacao", response_model=List[ReservationResponse], status_code=status.HTTP_200_OK)
def get_reservetions_solicitacao(
    db: Session = Depends(get_db),
    control: User = Depends(require_control)
):
    return reservation_service.get_reservations_solicitacao(db)

@router.patch("/devolver_emprestar", response_model=ReservationResponse, status_code= status.HTTP_200_OK)
async def devolucao_retirada(
    reservation_id: int,
    novo_status: str,
    obs: str, 
    file: UploadFile,    
    db: Session = Depends(get_db),
    control: User = Depends(require_control)
):
   return await reservation_service.devolver_emprestar(db, reservation_id, novo_status, obs, file)

@router.patch("/status", response_model=ReservationResponse, status_code= status.HTTP_200_OK)
def update_status(
    reservation_id: int,
    status: str,
    db: Session = Depends(get_db),
    control: User = Depends(require_control)
):
    return reservation_service.update_status(db, reservation_id, status)


