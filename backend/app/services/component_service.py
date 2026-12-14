from fastapi import HTTPException, status, UploadFile, File
from app.services.image_service import salvar_imagem
from sqlalchemy.orm import Session
from sqlalchemy import select, func
from app.repositories import waiting_list_repository

from app.models import Component, User, Reservation, ReservationStatus
from app.schemas import ComponentCreate, ComponentAvailableResponse
from app.repositories import component_repository

async def create_component(
    db: Session,
    component_data: str,
    file: UploadFile = File(...)   
):
   existing_component = component_repository.get_by_id(
      db,
      component_data.component_id
   )

   if existing_component:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Componente já registrado"
    )
   
   image_url = await salvar_imagem(file)
   
   component = Component(
       component_id=component_data.component_id,
       name = component_data.name,
       description = component_data.description,
       quantity = component_data.quantity ,
       state = component_data.state,
       obs = component_data.obs,
       image_url = image_url
   )

   return component_repository.create(db, component)

def get_by_id(
    db: Session,
    component_id: str
):
    component =  component_repository.get_by_id(db, component_id)

    if component is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Componente não encontrado"
        )
    return component

def get_all(
    db: Session
):
    components =  component_repository.get_all(db)

    if len(components)==0:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Componentes não encontrados"
            )
    return components

def quantity_component_available(
    db: Session,
    component_id: str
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

    status_ocupados = [

        ReservationStatus.RESERVED.value,

        ReservationStatus.CONFIRMED.value,

        ReservationStatus.BORROWED.value,

        ReservationStatus.LATE.value,

        ReservationStatus.BLOCKED.value
    ]

    quantidade_ocupada = db.scalar(

        select(
            func.coalesce(
                func.sum(Reservation.quantity),
                0
            )
        ).where(

            Reservation.component_id == component.id,

            Reservation.status.in_(status_ocupados)
        )
    )

    return component.quantity - quantidade_ocupada

def update_quantity(
    db: Session,
    component_id: str,
    new_quantity: int
):    
    component =  component_repository.get_by_id(db, component_id)
    if component is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Componente não encontrado"
            )
    component.quantity = new_quantity
    return component_repository.update(db, component)

def get_all_available(
    db: Session
):
    components =  component_repository.get_all(db)
    components_available = []

    for component in components:
        fila = waiting_list_repository.get_waiting_by_component(db,component.id)
        component_available=ComponentAvailableResponse(
            component_id=component.component_id,
            name = component.name,
            description=component.description,
            quantity=quantity_component_available(db, component.component_id),
            quantity_total= component.quantity,
            image_url = component.image_url,
            fila_total=len(fila)
        )
        components_available.append(component_available)

    return components_available


def delete(
    db: Session,
    component_id: str
):
    component =  component_repository.get_by_id(db, component_id)
    
    if component is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Componente não encontrado"
        )
    
    reservations = component.reservations

    devolucoes = 0

    status_devolvido = [
        "devolvido",
        "devolvido_atrasado"
    ]

    for reservation in reservations:
        if reservation.status not in status_devolvido:
            devolucoes+=1

    if devolucoes>0:
        raise HTTPException(
            status_code=409,
            detail="Não é possível excluir um equipamento que possui reservas vinculadas."
        )
    
    component_repository.delete(db, component)
    return {
        "detail": "Componente deletado"}