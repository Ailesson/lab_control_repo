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
from app.schemas import StudentResponse

from app.services import student_service


router = APIRouter(
    prefix="/student",
    tags=["Alunos autorizados"]
)


@router.post(
    "/importar/alunos",
    status_code=status.HTTP_200_OK
)
def importar_alunos(

    file: UploadFile = File(...),

    db: Session = Depends(get_db),

    admin: User = Depends(require_admin)
):

    return student_service.importar_csv(
        db,
        file
    )


@router.get(
    "/alunos",
    response_model=list[StudentResponse],
    status_code=status.HTTP_200_OK
)
def get_students(

    db: Session = Depends(get_db),

    admin: User = Depends(require_admin)
):

    return student_service.get_all(db)



@router.get(
    "/cpf/{cpf}/alunos",
    response_model=StudentResponse,
    status_code=status.HTTP_200_OK
)
def get_student_by_cpf(

    cpf: str,

    db: Session = Depends(get_db),

    admin: User = Depends(require_admin)
):

    return student_service.get_by_cpf(
        db,
        cpf
    )