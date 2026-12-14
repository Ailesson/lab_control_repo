from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Professor


def get_all(db: Session):

    return db.scalars(
        select(Professor).order_by(Professor.name.asc())
    ).all()


def get_by_id(
    db: Session,
    professor_id: int
):

    return db.get(Professor, professor_id)


def get_by_cpf(
    db: Session,
    cpf: str
):

    return db.scalar(
        select(Professor).where(
            Professor.cpf == cpf
        )
    )


def get_by_email(
    db: Session,
    email: str
):

    return db.scalar(
        select(Professor).where(
            Professor.email == email
        )
    )


def create(
    db: Session,
    professor: Professor
):

    db.add(professor)

    return professor


def update(
    db: Session,
    professor: Professor
):

    db.flush()

    return professor