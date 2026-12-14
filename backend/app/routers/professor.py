from fastapi import (
    APIRouter,
    Depends,
    UploadFile,
    File,
    status
)

from sqlalchemy.orm import Session

from app.core.database import get_db
from app.dependencies.auth import require_admin

from app.models import User
from app.schemas import ProfessorResponse

from app.services import professor_service


router = APIRouter(
    prefix="/professor",
    tags=["Professores autorizados"]
)


# ==========================================
# IMPORTAR PROFESSORES
# ==========================================

@router.post(
    "/importar/professores",
    status_code=status.HTTP_200_OK
)
def importar_professores(

    file: UploadFile = File(...),

    db: Session = Depends(get_db),

    admin: User = Depends(require_admin)
):

    return professor_service.importar_csv(
        db,
        file
    )


# ==========================================
# LISTAR PROFESSORES
# ==========================================

@router.get(
    "/professores",
    response_model=list[ProfessorResponse],
    status_code=status.HTTP_200_OK
)
def get_professors(

    db: Session = Depends(get_db),

    admin: User = Depends(require_admin)
):

    return professor_service.get_all(db)


# ==========================================
# CONSULTAR PROFESSOR POR CPF
# ==========================================

@router.get(
    "/cpf/{cpf}/professores",
    response_model=ProfessorResponse,
    status_code=status.HTTP_200_OK
)
def get_professor_by_cpf(

    cpf: str,

    db: Session = Depends(get_db),

    admin: User = Depends(require_admin)
):

    return professor_service.get_by_cpf(
        db,
        cpf
    )