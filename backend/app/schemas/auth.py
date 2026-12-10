from pydantic import BaseModel, EmailStr, Field


class Token(BaseModel):
    access_token: str
    token_type: str


class LoginRequest(BaseModel):
    cpf: str = Field(
        pattern=r"^[0-9]{11}$"
    )

    password: str


