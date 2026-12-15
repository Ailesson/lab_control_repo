from datetime import datetime, timezone
from zoneinfo import ZoneInfo
from enum import Enum

from sqlalchemy import Integer, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base

class ReservationStatus(str, Enum):
    CONFIRMED= "confirmado"
    BORROWED= "emprestado"
    LATE = "atrasado"
    RESERVED = "reservado"
    RETURNED = "devolvido"
    BLOCKED= "bloqueado"
    REFUSED= "recusado"
    RETURNED_LATE = "devolvido_atrasado"
    


class Reservation(Base):
    __tablename__ = "reservations"

    id: Mapped[int] = mapped_column(
        primary_key=True,
        index=True
    )

    user_id: Mapped[int] = mapped_column(
        ForeignKey("users.id"),
        nullable=False
    )

    component_id: Mapped[int] = mapped_column(
        ForeignKey("components.id"),
        nullable=False
    )

    quantity: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    loan_date: Mapped[datetime] = mapped_column(
        DateTime(timezone=True),
        default=lambda: datetime.now(ZoneInfo("America/Manaus")).replace(tzinfo=None),
        nullable=False
    )

    image_return: Mapped[str | None] = mapped_column(
                String(255),
                nullable=True,
                default=None
            )

    return_date: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        default= None,
        nullable=True
    )

    obs_return: Mapped[str]= mapped_column(
            String(255),
            nullable=True
    )

    image_retirada: Mapped[str | None] = mapped_column(
                String(255),
                nullable=True,
                default=None
            )

    retirada_date: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True),
        default= None,
        nullable=True
    )

    obs_retirada: Mapped[str]= mapped_column(
            String(255),
            nullable=True
    )


    expected_return_date: Mapped[datetime | None] = mapped_column(
            DateTime(timezone=True),
            nullable=False
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default= ReservationStatus.RESERVED.value,
        nullable=False
    )

    justificativa: Mapped[str]= mapped_column(
        String(255),
        nullable=False
    )

    Obs: Mapped[str]= mapped_column(
            String(255),
            nullable=True
    )


    user = relationship(
        "User",
        back_populates="reservations"
    )


    component = relationship(
        "Component",
        back_populates="reservations"
    )

    aviso_devolucao_enviado_em: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        default=None
    )

    aviso_atraso_enviado_em: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True,
        default=None
    )

    @property
    def component_code(self) -> int:
        return self.component.component_id

    @property
    def component_name(self) -> str:
        return self.component.name
    
    @property
    def user_name(self) -> str:
        return self.user.name

    @property
    def user_matricula(self) -> str:
            return self.user.matricula

    @property
    def user_email(self) -> str:
            return self.user.email