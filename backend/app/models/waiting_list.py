from datetime import datetime
from zoneinfo import ZoneInfo
from enum import Enum

from sqlalchemy import (
    Integer,
    String,
    DateTime,
    ForeignKey,
    CheckConstraint,
    Index,
    text
)

from sqlalchemy.orm import (
    Mapped,
    mapped_column,
    relationship
)

from app.core.database import Base

class WaitingStatus(str, Enum):

    WAITING = "aguardando"
    CONVERTED = "convertido"
    CANCELLED = "cancelado"
    EXPIRED = "expirado"

class WaitingList(Base):

    __tablename__ = "waiting_list"

    __table_args__ = (

        CheckConstraint(
            "quantity > 0",
            name="ck_waiting_quantity"
        ),

        CheckConstraint(
            "duration_days BETWEEN 1 AND 7",
            name="ck_waiting_duration"
        ),

        Index(
            "uq_waiting_user_component",
            "user_id",
            "component_id",
            unique=True,
            sqlite_where=text("status = 'aguardando'")
        ),
    )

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

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(
            ZoneInfo("America/Manaus")
        ).replace(tzinfo=None),
        nullable=False
    )

    duration_days: Mapped[int] = mapped_column(
        Integer,
        nullable=False
    )

    justificativa: Mapped[str] = mapped_column(
        String(255),
        nullable=False
    )

    obs: Mapped[str | None] = mapped_column(
        String(255),
        nullable=True
    )

    status: Mapped[str] = mapped_column(
        String(20),
        default=WaitingStatus.WAITING.value,
        nullable=False
    )

    notified_at: Mapped[datetime | None] = mapped_column(
        DateTime,
        nullable=True
    )

    reservation_id: Mapped[int | None] = mapped_column(
        ForeignKey("reservations.id"),
        nullable=True,
        unique=True
    )

    user = relationship("User")

    component = relationship("Component")

    reservation = relationship("Reservation")

    @property
    def component_code(self) -> str:

        return self.component.component_id

    @property
    def component_name(self) -> str:

        return self.component.name

    @property
    def user_name(self) -> str:

        return self.user.name

    @property
    def user_email(self) -> str:

        return self.user.email