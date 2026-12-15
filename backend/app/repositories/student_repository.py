from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Student


def get_all(db: Session):

    return db.scalars(
        select(Student).order_by(Student.name.asc())
    ).all()


def get_by_id(
    db: Session,
    student_id: int
):

    return db.get(Student, student_id)


def get_by_cpf(
    db: Session,
    cpf: str
):

    return db.scalar(
        select(Student).where(
            Student.cpf == cpf
        )
    )


def get_by_email(
    db: Session,
    email: str
):
    return db.scalar(
        select(Student).where(
            Student.email == email
        )
    )


def create(
    db: Session,
    student: Student
):
    db.add(student)
    return student


def update(
    db: Session,
    student: Student
):
    db.flush()
    return student