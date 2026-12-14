import csv
import io
import re

from fastapi import HTTPException, UploadFile, status

from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from pydantic import EmailStr, TypeAdapter, ValidationError


TAMANHO_MAXIMO = 5 * 1024 * 1024

email_validator = TypeAdapter(EmailStr)


# ==========================================
# NORMALIZAR CPF
# ==========================================

def normalizar_cpf(cpf: str) -> str:

    cpf = cpf.strip()

    if re.fullmatch(
        r"[0-9]{3}\.[0-9]{3}\.[0-9]{3}-[0-9]{2}",
        cpf
    ):

        cpf = cpf.replace(".", "").replace("-", "")

    if not re.fullmatch(r"[0-9]{1,11}", cpf):

        raise ValueError("CPF inválido.")

    return cpf.zfill(11)


# ==========================================
# VALIDAR CPF
# ==========================================

def validar_cpf(cpf: str) -> bool:

    if not re.fullmatch(r"[0-9]{11}", cpf):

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


# ==========================================
# CONSULTAR POR CPF
# ==========================================

def get_by_cpf(
    db: Session,
    cpf: str,
    repository,
    categoria: str
):

    try:

        cpf = normalizar_cpf(cpf)

    except ValueError:

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="CPF inválido."
        )

    registro = repository.get_by_cpf(
        db,
        cpf
    )

    if registro is None:

        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"{categoria} não encontrado."
        )

    return registro


# ==========================================
# IMPORTAR ARQUIVO CSV
# ==========================================

def importar_csv(
    db: Session,
    file: UploadFile,
    model,
    repository
):

    # ======================================
    # VALIDAR ARQUIVO
    # ======================================

    if not (file.filename or "").lower().endswith(".csv"):

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="O arquivo deve estar no formato CSV."
        )

    conteudo = file.file.read(
        TAMANHO_MAXIMO + 1
    )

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

    # ======================================
    # VALIDAR CODIFICAÇÃO
    # ======================================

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

    # ======================================
    # PROCESSAR LINHAS DO CSV
    # ======================================

    try:

        for numero_linha, linha in enumerate(
            leitor,
            start=1
        ):

            # Ignorar linhas vazias

            if not linha or not any(
                campo.strip() for campo in linha
            ):

                continue

            if len(linha) != 3:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Linha {numero_linha} inválida. "
                        "São esperadas três colunas."
                    )
                )

            # ==============================
            # NORMALIZAR DADOS
            # ==============================

            try:

                cpf = normalizar_cpf(linha[0])

            except ValueError:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"CPF inválido na linha "
                        f"{numero_linha}."
                    )
                )

            email = linha[1].strip().lower()

            nome = linha[2].strip()

            # ==============================
            # VALIDAR CPF
            # ==============================

            if not validar_cpf(cpf):

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"CPF inválido na linha "
                        f"{numero_linha}."
                    )
                )

            # ==============================
            # VALIDAR E-MAIL
            # ==============================

            try:

                email = str(
                    email_validator.validate_python(email)
                ).lower()

            except ValidationError:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"E-mail inválido na linha "
                        f"{numero_linha}."
                    )
                )

            if len(email) > 255:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"E-mail muito longo na linha "
                        f"{numero_linha}."
                    )
                )

            # ==============================
            # VALIDAR NOME
            # ==============================

            if not nome or len(nome) > 150:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"Nome inválido na linha "
                        f"{numero_linha}."
                    )
                )

            # ==============================
            # VERIFICAR DUPLICIDADES
            # ==============================

            if cpf in cpfs:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"CPF duplicado na linha "
                        f"{numero_linha}."
                    )
                )

            if email in emails:

                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=(
                        f"E-mail duplicado na linha "
                        f"{numero_linha}."
                    )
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
            detail=(
                "O arquivo possui uma estrutura CSV inválida."
            )
        )

    if not registros:

        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Nenhum registro encontrado no arquivo."
        )

    # ======================================
    # SALVAR REGISTROS NO BANCO
    # ======================================

    try:

        for registro in registros:

            pessoa = repository.get_by_cpf(
                db,
                registro["cpf"]
            )

            # ==============================
            # ATUALIZAR REGISTRO EXISTENTE
            # ==============================

            if pessoa is not None:

                if (
                    pessoa.name == registro["name"]
                    and pessoa.email == registro["email"]
                ):

                    ignorados += 1

                    continue

                pessoa.name = registro["name"]

                pessoa.email = registro["email"]

                atualizados += 1

            # ==============================
            # CADASTRAR NOVO REGISTRO
            # ==============================

            else:

                pessoa = model(

                    cpf=registro["cpf"],

                    name=registro["name"],

                    email=registro["email"],

                    is_active=True
                )

                repository.create(
                    db,
                    pessoa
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

    # ======================================
    # RETORNAR RESULTADO
    # ======================================

    return {

        "message": "Importação realizada com sucesso.",

        "total": len(registros),

        "cadastrados": cadastrados,

        "atualizados": atualizados,

        "ignorados": ignorados
    }


# ==========================================
# VALIDAR PESSOA AUTORIZADA
# ==========================================

def validar_autorizado(
    db: Session,
    cpf: str,
    repository,
    categoria: str
):

    erro = HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail=(
            "Os dados informados não correspondem "
            f"a um {categoria} autorizado pela faculdade."
        )
    )

    try:

        cpf = normalizar_cpf(cpf)


    except (ValueError, ValidationError):

        raise erro

    if not validar_cpf(cpf):

        raise erro

    pessoa = repository.get_by_cpf(
        db,
        cpf
    )

    if (
        pessoa is None
        or not pessoa.is_active
    ):

        raise erro

    return pessoa