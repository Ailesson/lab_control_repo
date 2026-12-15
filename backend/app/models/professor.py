
from datetime import datetime
from zoneinfo import ZoneInfo

from sqlalchemy import String, Boolean, DateTime
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


class Professor(Base):

    __tablename__ = "professors"

    id: Mapped[int] = mapped_column(
        primary_key=True,
        index=True
    )

    cpf: Mapped[str] = mapped_column(
        String(11),
        unique=True,
        index=True,
        nullable=False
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

    is_active: Mapped[bool] = mapped_column(
        Boolean,
        default=True,
        nullable=False
    )

    created_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(ZoneInfo("America/Manaus")).replace(tzinfo=None),
        nullable=False
    )

    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(ZoneInfo("America/Manaus")).replace(tzinfo=None),
        onupdate=lambda: datetime.now(ZoneInfo("America/Manaus")).replace(tzinfo=None),
        nullable=False
    )
