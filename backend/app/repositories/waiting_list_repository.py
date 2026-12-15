from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import WaitingList, WaitingStatus

def get_all(db: Session):

    return db.scalars(
        select(WaitingList).order_by(
            WaitingList.created_at.asc(),
            WaitingList.id.asc()
        )
    ).all()

def get_by_id(
    db: Session,
    waiting_id: int
):

    return db.get(
        WaitingList,
        waiting_id
    )

def get_by_user(
    db: Session,
    user_id: int
):

    return db.scalars(

        select(WaitingList).where(
            WaitingList.user_id == user_id
        ).order_by(
            WaitingList.created_at.desc(),
            WaitingList.id.desc()
        )

    ).all()

def get_waiting_by_component(
    db: Session,
    component_id: int
):

    return db.scalars(
        select(WaitingList).where(
            WaitingList.component_id == component_id,
            WaitingList.status == WaitingStatus.WAITING.value

        ).order_by(
            WaitingList.created_at.asc(),
            WaitingList.id.asc()
        )
    ).all()

def get_waiting(db: Session):

    return db.scalars(
        select(WaitingList).where(
            WaitingList.status == WaitingStatus.WAITING.value

        ).order_by(
            WaitingList.component_id.asc(),
            WaitingList.created_at.asc(),
            WaitingList.id.asc()

        )

    ).all()

def get_existing(
    db: Session,
    user_id: int,
    component_id: int
):

    return db.scalar(
        select(WaitingList).where(
            WaitingList.user_id == user_id,
            WaitingList.component_id == component_id,
            WaitingList.status == WaitingStatus.WAITING.value
        )

    )

def get_pending_notifications(db: Session):

    return db.scalars(
        select(WaitingList).where(
            WaitingList.status == WaitingStatus.CONVERTED.value,
            WaitingList.notified_at.is_(None)

        ).order_by(
            WaitingList.id.asc()
        )

    ).all()

def create(
    db: Session,
    waiting: WaitingList
):
    db.add(waiting)
    db.flush()

    return waiting

def update(
    db: Session,
    waiting: WaitingList
):

    db.flush()

    return waiting