import csv
import io
import re

from fastapi import HTTPException, UploadFile, status

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from pydantic import EmailStr, TypeAdapter, ValidationError

from app.models import Student
from app.repositories import student_repository


TAMANHO_MAXIMO = 5 * 1024 * 1024

email_validator = TypeAdapter(EmailStr)

def normalizar_cpf(cpf: str) -> str:

    cpf = cpf.strip()

    if re.fullmatch(r"[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}", cpf):

        cpf = cpf.replace(".", "").replace("-", "")

    if not re.fullmatch(r"[0-9]{1,11}", cpf):

        raise ValueError("CPF inválido.")

    return cpf.zfill(11)



def validar_cpf(cpf: str) -> bool:

    if len(cpf) != 11:

        return False

    if cpf == cpf[0] * 11:

        return False

    for i in range(9, 11):

        soma = sum(
            int(cpf[j]) * (i + 1 - j)
            for j in range(i)
        )

        digito = (soma * 10) % 11

        if digito == 10:

            digito = 0

        if digito != int(cpf[i]):

            return False

    return True



def get_all(db: Session):

    return student_repository.get_all(db)



def get_by_cpf(
    db: Session,
    cpf: str
):

    try:

        cpf = normalizar_cpf(cpf)

    except ValueError:

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CPF inválido."
        )

    student = student_repository.get_by_cpf(
        db,
        cpf
    )

    if student is None:

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Aluno não encontrado."
        )

    return student



def importar_csv(
    db: Session,
    file: UploadFile
):


    if not (file.filename or "").lower().endswith(".csv"):

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O arquivo deve estar no formato CSV."
        )

    conteudo = file.file.read(TAMANHO_MAXIMO + 1)

    if len(conteudo) > TAMANHO_MAXIMO:

        raise HTTPException(
            status_code=413,
            detail="O arquivo deve possuir até 5 MB."
        )

    if not conteudo:

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O arquivo está vazio."
        )


    try:

        texto = conteudo.decode("utf-8-sig")

    except UnicodeDecodeError:

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Codificação inválida. Utilize CSV UTF-8."
        )


    leitor = csv.reader(
        io.StringIO(texto),
        delimiter=",",
        strict=True
    )

    registros = []

    cpfs = set()

    emails = set()

    cadastrados = 0

    atualizados = 0

    ignorados = 0


    try:

        for numero_linha, linha in enumerate(leitor, start=1):

            # Ignorar linhas vazias

            if not linha or not any(campo.strip() for campo in linha):

                continue

            if len(linha) != 3:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Linha {numero_linha} inválida. "
                        "São esperadas três colunas."
                    )
                )


            try:

                cpf = normalizar_cpf(linha[0])

            except ValueError:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"CPF inválido na linha {numero_linha}."
                )

            email = linha[1].strip().lower()

            nome = linha[2].strip()


            if not validar_cpf(cpf):

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"CPF inválido na linha {numero_linha}."
                )


            try:

                email = str(
                    email_validator.validate_python(email)
                ).lower()

            except ValidationError:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"E-mail inválido na linha {numero_linha}."
                )

            if len(email) > 255:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"E-mail muito longo na linha {numero_linha}."
                )


            if not nome or len(nome) > 150:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"Nome inválido na linha {numero_linha}."
                )


            if cpf in cpfs:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"CPF duplicado na linha {numero_linha}."
                )

            if email in emails:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"E-mail duplicado na linha {numero_linha}."
                )

            cpfs.add(cpf)

            emails.add(email)

            registros.append({

                "cpf": cpf,

                "email": email,

                "name": nome
            })

    except csv.Error:

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O arquivo possui uma estrutura CSV inválida."
        )

    if not registros:

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nenhum aluno encontrado no arquivo."
        )

    try:

        for registro in registros:

            student = student_repository.get_by_cpf(
                db,
                registro["cpf"]
            )


            if student is not None:

                if (
                    student.name == registro["name"]
                    and student.email == registro["email"]
                ):

                    ignorados += 1

                    continue

                student.name = registro["name"]

                student.email = registro["email"]

                atualizados += 1


            else:

                student = Student(

                    cpf=registro["cpf"],

                    name=registro["name"],

                    email=registro["email"],

                    is_active=True
                )

                student_repository.create(
                    db,
                    student
                )

                cadastrados += 1

        db.commit()

    except IntegrityError:

        db.rollback()

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                "Existem conflitos entre os dados do CSV "
                "e os registros armazenados no banco."
            )
        )

    except Exception:

        db.rollback()

        raise


    return {

        "message": "Importação realizada com sucesso.",

        "total": len(registros),

        "cadastrados": cadastrados,

        "atualizados": atualizados,

        "ignorados": ignorados
    }


def validar_aluno(
    db: Session,
    cpf: str,
    email: str
):

    erro = HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=(
            "Os dados informados não correspondem "
            "a um aluno autorizado pela faculdade."
        )
    )

    try:

        cpf = normalizar_cpf(cpf)

        email = str(
            email_validator.validate_python(email.strip())
        ).lower()

    except (ValueError, ValidationError):

        raise erro

    if not validar_cpf(cpf):

        raise erro

    student = student_repository.get_by_cpf(
        db,
        cpf
    )

    if (
        student is None
        or not student.is_active
    ):

        raise erro

    return student