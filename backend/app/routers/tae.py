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
from app.schemas import TaeResponse

from app.services import tae_service


router = APIRouter(
    prefix="/tae",
    tags=["TAEs autorizados"]
)


# ==========================================
# IMPORTAR TAEs
# ==========================================

@router.post(
    "/importar/taes",
    status_code=status.HTTP_200_OK
)
def importar_taes(

    file: UploadFile = File(...),

    db: Session = Depends(get_db),

    admin: User = Depends(require_admin)
):

    return tae_service.importar_csv(
        db,
        file
    )


# ==========================================
# LISTAR TAEs
# ==========================================

@router.get(
    "/taes",
    response_model=list[TaeResponse],
    status_code=status.HTTP_200_OK
)
def get_taes(

    db: Session = Depends(get_db),

    admin: User = Depends(require_admin)
):

    return tae_service.get_all(db)


# ==========================================
# CONSULTAR TAE POR CPF
# ==========================================

@router.get(
    "/cpf/{cpf}/taes",
    response_model=TaeResponse,
    status_code=status.HTTP_200_OK
)
def get_tae_by_cpf(

    cpf: str,

    db: Session = Depends(get_db),

    admin: User = Depends(require_admin)
):

    return tae_service.get_by_cpf(
        db,
        cpf
    )