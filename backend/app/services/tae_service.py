from fastapi import UploadFile

from sqlalchemy.orm import Session

from app.models import Tae

from app.repositories import tae_repository

from app.services import authorized_service


# ==========================================
# LISTAR TAEs
# ==========================================

def get_all(db: Session):

    return tae_repository.get_all(db)


# ==========================================
# CONSULTAR TAE POR CPF
# ==========================================

def get_by_cpf(
    db: Session,
    cpf: str
):

    return authorized_service.get_by_cpf(

        db=db,

        cpf=cpf,

        repository=tae_repository,

        categoria="TAE"
    )


# ==========================================
# IMPORTAR TAEs
# ==========================================

def importar_csv(
    db: Session,
    file: UploadFile
):

    return authorized_service.importar_csv(

        db=db,

        file=file,

        model=Tae,

        repository=tae_repository
    )


# ==========================================
# VALIDAR TAE AUTORIZADO
# ==========================================

def validar_tae(
    db: Session,
    cpf: str,
):

    return authorized_service.validar_autorizado(

        db=db,

        cpf=cpf,

        repository=tae_repository,

        categoria="TAE"
    )