"""add punicao to users

Revision ID: 76ba1a654000
Revises: 2680d150df89
Create Date: 2026-12-06 22:25:46.970140

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '76ba1a654000'
down_revision: Union[str, Sequence[str], None] = '2680d150df89'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column("punicao", sa.DateTime(), nullable=True)
    )


def downgrade() -> None:
    op.drop_column("users", "punicao")
