from fastapi import UploadFile

from sqlalchemy.orm import Session

from app.models import Professor

from app.repositories import professor_repository

from app.services import authorized_service


# ==========================================
# LISTAR PROFESSORES
# ==========================================

def get_all(db: Session):

    return professor_repository.get_all(db)


# ==========================================
# CONSULTAR PROFESSOR POR CPF
# ==========================================

def get_by_cpf(
    db: Session,
    cpf: str
):

    return authorized_service.get_by_cpf(

        db=db,

        cpf=cpf,

        repository=professor_repository,

        categoria="Professor"
    )


# ==========================================
# IMPORTAR PROFESSORES
# ==========================================

def importar_csv(
    db: Session,
    file: UploadFile
):

    return authorized_service.importar_csv(

        db=db,

        file=file,

        model=Professor,

        repository=professor_repository
    )


# ==========================================
# VALIDAR PROFESSOR AUTORIZADO
# ==========================================

def validar_professor(
    db: Session,
    cpf: str,
):

    return authorized_service.validar_autorizado(

        db=db,

        cpf=cpf,

        repository=professor_repository,

        categoria="professor"
    )