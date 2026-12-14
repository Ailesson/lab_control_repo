from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from enum import Enum
from sqlalchemy import Index
from sqlalchemy import String, Boolean, DateTime
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


class UserRole(str, Enum):
    ADMIN = "admin"
    WAREHOUSE = "control"
    USER = "user"

class Status(str, Enum):
    BLOCKED = "Bloqueado"
    RELEASED = "Liberado"
    INACTIVE = "Inativo"



class User(Base):
    __tablename__ = "users"

    __table_args__ = (

        Index(
            "ux_users_cpf",
            "cpf",
            unique=True
        ),

        Index(
            "ux_users_matricula",
            "matricula",
            unique=True
        ),
    )

    id: Mapped[int] = mapped_column(
        primary_key=True,
        index=True
    )

    name: Mapped[str] = mapped_column(
        String(150),
        nullable=False
    )

    email: Mapped[str] = mapped_column(
        String(255),
        unique=True,
        index=True,
        nullable=False
    )

    password_hash: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )

    role: Mapped[str] = mapped_column(
        String(30),
        default=UserRole.USER.value,
        nullable=False
    )

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(ZoneInfo("America/Manaus")),
        nullable=False
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(ZoneInfo("America/Manaus")),
        onupdate=lambda: datetime.now(ZoneInfo("America/Manaus")),
        nullable=False
    )

    cpf: Mapped[str] = mapped_column(
        String(11),
        nullable=False
    )

    telefone:Mapped[str] = mapped_column(
        String(11),
        nullable=True
    )

    matricula: Mapped[str] = mapped_column(
        String(8),
        nullable=False
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default= Status.RELEASED.value,
        nullable=True
    )

    punicao: Mapped[datetime] = mapped_column(
        DateTime,
        nullable=True,
        default=None
    )

    vinculo: Mapped[str] = mapped_column(
        String(200),
        nullable=True
    )

    reservations: Mapped[list["Reservation"]] = relationship(
        "Reservation",
        back_populates="user",
        cascade="all, delete-orphan"
    )

    password_resets = relationship(
        "PasswordReset",
        back_populates="user",
        cascade="all, delete-orphan"
    )