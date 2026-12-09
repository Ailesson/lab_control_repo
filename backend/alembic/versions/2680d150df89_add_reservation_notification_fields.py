"""add reservation notification fields

Revision ID: 2680d150df89
Revises: 58b57a858adc
Create Date: 2026-12-06 20:45:46.119019

"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


# revision identifiers, used by Alembic.
revision: str = '2680d150df89'
down_revision: Union[str, Sequence[str], None] = '58b57a858adc'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:

    op.add_column(
        "reservations",
        sa.Column(
            "aviso_devolucao_enviado_em",
            sa.DateTime(),
            nullable=True
        )
    )

    op.add_column(
        "reservations",
        sa.Column(
            "aviso_atraso_enviado_em",
            sa.DateTime(),
            nullable=True
        )
    )

def downgrade() -> None:

    with op.batch_alter_table("reservations") as batch_op:

        batch_op.drop_column("aviso_atraso_enviado_em")

        batch_op.drop_column("aviso_devolucao_enviado_em")
