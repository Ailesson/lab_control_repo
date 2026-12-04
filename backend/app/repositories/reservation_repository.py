from datetime import datetime

from sqlalchemy import select
from sqlalchemy import update as sql_update
from sqlalchemy.orm import Session

from app.models import Reservation, ReservationStatus


def get_all(db: Session):
    return db.scalars(
        select(Reservation)
    ).all()

def get_by_id(db: Session, reservation_id: int):
    return db.get(Reservation, reservation_id)

def get_atrasados(db: Session, user_id: int):
    return db.scalars(
        select(Reservation).where(
            Reservation.user_id == user_id,
            Reservation.status == ReservationStatus.LATE
        )
    ).all()



def create(db: Session, reservation: Reservation):
    db.add(reservation)
    db.commit()
    db.refresh(reservation)

    return reservation


def delete(db: Session, reservation: Reservation):
    db.delete(reservation)
    db.commit()

def update(db: Session, reservation: Reservation):
    db.commit()
    db.refresh(reservation)
    
    return reservation


def atualizar_reservas_atrasadas(db: Session, agora: datetime):
    stmt = (sql_update(Reservation).where(
            Reservation.status == ReservationStatus.BORROWED.value,
            Reservation.expected_return_date < agora,
            Reservation.return_date.is_(None)
        ).values(status=ReservationStatus.LATE.value)
    )

    resultado = db.execute(stmt,execution_options={"synchronize_session": False})

    db.commit()

    return resultado.rowcount