from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Tae


def get_all(db: Session):

    return db.scalars(
        select(Tae).order_by(Tae.name.asc())
    ).all()


def get_by_id(
    db: Session,
    tae_id: int
):

    return db.get(Tae, tae_id)


def get_by_cpf(
    db: Session,
    cpf: str
):

    return db.scalar(
        select(Tae).where(
            Tae.cpf == cpf
        )
    )


def get_by_email(
    db: Session,
    email: str
):

    return db.scalar(
        select(Tae).where(
            Tae.email == email
        )
    )


def create(
    db: Session,
    tae: Tae
):

    db.add(tae)

    return tae


def update(
    db: Session,
    tae: Tae
):

    db.flush()

    return tae