from pwdlib import PasswordHash
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo
from fastapi.security import OAuth2PasswordBearer

from app.core.config import settings

import jwt
import secrets
import hashlib


oauth2_scheme = OAuth2PasswordBearer(
    tokenUrl="/auth/login"
)


password_hash = PasswordHash.recommended()


SECRET_KEY = settings.SECRET_KEY
ALGORITHM = settings.ALGORITHM
ACCESS_TOKEN_EXPIRE_MINUTES = settings.ACCESS_TOKEN_EXPIRE_MINUTES


def hash_password(password: str) -> str:
    return password_hash.hash(password)

def verify_password(
    simple_password: str,
    hashed_password: str
) -> bool:
    return password_hash.verify(
        simple_password,
        hashed_password
    )

def create_access_token(
    data: dict,
    expires_delta: timedelta | None = None
) -> str:

    to_encode = data.copy()

    if expires_delta is not None:

        expire = datetime.now(ZoneInfo("America/Manaus")) + expires_delta
    else:
        expire = datetime.now(ZoneInfo("America/Manaus")) + timedelta(
            minutes=ACCESS_TOKEN_EXPIRE_MINUTES
        )

    to_encode.update({
        "exp": expire
    })

    token = jwt.encode(
        to_encode,
        SECRET_KEY,
        algorithm=ALGORITHM
    )

    return token

def gerar_token_recuperacao() -> str:

    return secrets.token_urlsafe(32)


def gerar_hash_token(token: str) -> str:

    return hashlib.sha256(
        token.encode("utf-8")
    ).hexdigest()